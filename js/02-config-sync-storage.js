    /*************************************************************************
     * A. KONFIGURASI API GOOGLE APPS SCRIPT
     *************************************************************************/
    const APP_BUILD_CHANNEL = 'dev';
    const DEFAULT_SCRIPT_URL = "https://script.google.com/macros/s/TEMPEL_URL_DEV_DI_PENGATURAN/exec";
    let SCRIPT_URL = (function () {
      const savedUrl = localStorage.getItem('CAPTAIN_GAS_URL');
      const lastChan = localStorage.getItem('CAPTAIN_LAST_CHANNEL');
      const hasInjectedUrl = !DEFAULT_SCRIPT_URL.includes('TEMPEL_' + 'URL_DEV');
      if ((APP_BUILD_CHANNEL === 'canary' || APP_BUILD_CHANNEL === 'prod') && lastChan !== APP_BUILD_CHANNEL && hasInjectedUrl) {
        try { localStorage.setItem('CAPTAIN_LAST_CHANNEL', APP_BUILD_CHANNEL); } catch (_) {}
        return DEFAULT_SCRIPT_URL;
      }
      return savedUrl || DEFAULT_SCRIPT_URL;
    })();
    let POLL_INTERVAL_SEC = Number(localStorage.getItem('CAPTAIN_POLL_SEC')) || 5;
    let pollTimerId = null;
    let isFetchingOrders = false;
    let currentStaffPin = localStorage.getItem('CAPTAIN_STAFF_PIN') || sessionStorage.getItem('CAPTAIN_STAFF_PIN') || '';
    const CLIENT_APP_VERSION = 'v6.0';
    let lastServerApiVersion = '-';
    let lastServerRequireGetPin = null;

    // P10: Sanitasi XSS untuk render data dinamis
    function escapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function initCanaryChannelUI() {
      if (APP_BUILD_CHANNEL !== 'canary') return;
      const badge = document.getElementById('headerCanaryBadge');
      if (badge) badge.classList.remove('hidden');
      try { document.title = 'Captain Coffee POS v6.0 [CANARY]'; } catch (_) {}
    }

    async function showCanaryDiagnostics() {
      const endpointTail = String(SCRIPT_URL || '').slice(-10) || '-';
      const pinStatusLabel = lastServerRequireGetPin === false
        ? 'FALSE (Aman Canary)'
        : (lastServerRequireGetPin === true ? 'TRUE (Aktif)' : 'Belum sync');
      const dataVer = Number(window._lastDataVersion || 0);
      let outboxCount = 0;
      try {
        if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.getPendingItems === 'function') {
          const pending = await SyncQueue.getPendingItems();
          outboxCount = Array.isArray(pending) ? pending.length : 0;
        }
      } catch (_) {}
      const tierLabel = (typeof DeviceTierEngine !== 'undefined' && typeof DeviceTierEngine.isLiteMode === 'function' && DeviceTierEngine.isLiteMode())
        ? 'Lite (RAM 2GB)'
        : 'Full';
      const floatAmt = (typeof ShiftEngine !== 'undefined' && typeof ShiftEngine.getOpeningFloat === 'function')
        ? ShiftEngine.getOpeningFloat()
        : 100000;
      const floatFmt = typeof formatRupiah === 'function' ? formatRupiah(floatAmt) : `Rp ${floatAmt}`;

      const msg = [
        `• Kanal Build   : ${APP_BUILD_CHANNEL.toUpperCase()} (${CLIENT_APP_VERSION})`,
        `• Endpoint GAS  : ...${endpointTail}`,
        `• API Backend   : v${lastServerApiVersion}`,
        `• require_get_pin: ${pinStatusLabel}`,
        `• Data Version  : ${dataVer}`,
        `• Antrean Outbox: ${outboxCount} transaksi`,
        `• Mode Perangkat: ${tierLabel}`,
        `• Modal Awal    : ${floatFmt}`
      ].join('\n');

      if (typeof KioskDialogEngine !== 'undefined' && typeof KioskDialogEngine.alert === 'function') {
        await KioskDialogEngine.alert({
          title: 'Diagnostik Canary v6.0',
          message: msg,
          tone: 'info'
        });
      } else if (typeof showToast === 'function') {
        showToast(msg.replace(/\n/g, ' | '), 'amber');
      }
    }

    // P7: Generator Order ID collision-proof
    function generateCollisionProofOrderId(location) {
      const pad = n => String(n).padStart(2, '0');
      const d = new Date();
      const yy = String(d.getFullYear()).slice(-2);
      const mm = pad(d.getMonth() + 1);
      const dd = pad(d.getDate());
      const hh = pad(d.getHours());
      const min = pad(d.getMinutes());
      const ss = pad(d.getSeconds());
      const tablePart = String(location || '01').replace(/[^0-9]/g, '').slice(0, 2).padStart(2, '0') || '01';
      const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
      return `CAP-${yy}${mm}${dd}-${hh}${min}${ss}-${tablePart}${rand}`;
    }

    function isTodayDate(ts) {
      if (!ts) return false;
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      const todayStr = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
      return String(ts).includes(todayStr);
    }

    /*************************************************************************
     * B. KATALOG MENU CAPTAIN COFFEE x CHILL (FALLBACK AWAL SEBELUM SYNC)
     *************************************************************************/
    let MENU_CATALOG = [
  {
    "id": "bc1",
    "name": "Specialty Pour Over",
    "price": 18000,
    "category": "bc",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "bc2",
    "name": "Es Kopi Susu Sejawat",
    "price": 18000,
    "category": "bc",
    "mainTab": "minuman",
    "badge": "Best Seller",
    "is_available": true,
    "image": "https://raw.githubusercontent.com/kartarjatiwuni-lab/CaptainMenu2026/main/sejawat.png",
    "description": "",
    "options": {
      "Ice": [
        "Less",
        "Regular",
        "Extra"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "bc3",
    "name": "Dirty Latte",
    "price": 22000,
    "category": "bc",
    "mainTab": "minuman",
    "badge": "Populer",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Sugar": [
        "No Sugar",
        "Regular"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf1",
    "name": "Single Shot Spro",
    "price": 13000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1510591509098-f4fdc6d0ff04?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ],
      "Beans": [
        "House Blend",
        "Arabica +2000"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf2",
    "name": "Double Shot Spro",
    "price": 15000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ],
      "Beans": [
        "House Blend",
        "Arabica +2000"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf3",
    "name": "Americano",
    "price": 15000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "Best Seller",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1551030173-122aabc4489c?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ],
      "Beans": [
        "House Blend",
        "Arabica +2000"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf4",
    "name": "Magic Latte",
    "price": 20000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1534778101976-62847782c213?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ],
      "Beans": [
        "House Blend",
        "Arabica +2000"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf5",
    "name": "Cappucino",
    "price": 20000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "Populer",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ],
      "Beans": [
        "House Blend",
        "Arabica +2000"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf6",
    "name": "Mochacino",
    "price": 20000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1578314675249-a6910f80cc4e?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf7",
    "name": "Matcha Fusion",
    "price": 20000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf8",
    "name": "Banana Fusion",
    "price": 20000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf9",
    "name": "Caramel Latte",
    "price": 18000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1485808191679-5f86510681a2?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf10",
    "name": "Vanilla Latte",
    "price": 18000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1570968915860-54d5c301fa9f?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf11",
    "name": "Hazelnut Latte",
    "price": 18000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "cf12",
    "name": "Kopi Susu Harian",
    "price": 18000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "cf13",
    "name": "Tubruk Robusta",
    "price": 10000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "cf14",
    "name": "Tubruk Robusta Susu",
    "price": 13000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1512568400610-62da28bc8a13?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "cf15",
    "name": "Tubruk Robusta Coklat",
    "price": 15000,
    "category": "coffee",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "nc1",
    "name": "Strawberry Latte",
    "price": 16000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1579954115545-a95591f28bfc?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "nc2",
    "name": "Mango Latte",
    "price": 16000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1546173159-315724a31696?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "nc3",
    "name": "Choco Latte",
    "price": 16000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/choco%20latte.png",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "nc4",
    "name": "Matcha Latte",
    "price": 16000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "Populer",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "nc5",
    "name": "Red Velvet Latte",
    "price": 16000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1586788680434-30d324b2d46f?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "nc6",
    "name": "Taro Latte",
    "price": 16000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "nc7",
    "name": "Choco Hazelnut",
    "price": 18000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "nc8",
    "name": "Choco Banana",
    "price": 18000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Serv": [
        "Hot",
        "Iced"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "nc9",
    "name": "Matcha Crunch",
    "price": 18000,
    "category": "latte",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1536256263959-770b48d82b0a?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "tea1",
    "name": "Milk Tea",
    "price": 16000,
    "category": "tea",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "tea2",
    "name": "Lemon Tea",
    "price": 16000,
    "category": "tea",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "tea3",
    "name": "Mango Tea",
    "price": 16000,
    "category": "tea",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1499638673689-79a0b5115d87?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "tea4",
    "name": "Lychee Tea",
    "price": 16000,
    "category": "tea",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "tea5",
    "name": "Strawberry Tea",
    "price": 16000,
    "category": "tea",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1560512823-829485b8bf24?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sq1",
    "name": "Lemon Squash",
    "price": 16000,
    "category": "squash",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sq2",
    "name": "Mango Squash",
    "price": 16000,
    "category": "squash",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1546173159-315724a31696?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sq3",
    "name": "Lychee Squash",
    "price": 16000,
    "category": "squash",
    "mainTab": "minuman",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sq4",
    "name": "Strawberry Squash",
    "price": 16000,
    "category": "squash",
    "mainTab": "minuman",
    "badge": "Best Seller",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1560512823-829485b8bf24?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "chef1",
    "name": "Chicken Blackpepper",
    "price": 20000,
    "category": "chef",
    "mainTab": "makanan",
    "badge": "Populer",
    "is_available": true,
    "image": "https://i.ibb.co.com/N2RY7nrs/chicken-blackpepper.png",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "chef2",
    "name": "Mie Nyemek",
    "price": 16000,
    "category": "chef",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1612929633738-8fe01f72810c?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Pedas": [
        "Rendah",
        "Sedang",
        "Pedas"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "chef3",
    "name": "Tahu Gejrot",
    "price": 12000,
    "category": "chef",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1626200419143-f28427e1f13b?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "hm1",
    "name": "Tongkol Suwir",
    "price": 16000,
    "category": "hangout",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/tongkol%20suwir.png",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "hm2",
    "name": "Telor Crispy",
    "price": 16000,
    "category": "hangout",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/telor%20crispy.png",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "hm3",
    "name": "Nasi Kulit Ayam",
    "price": 20000,
    "category": "hangout",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/kulit%20crispy.png",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "hm5",
    "name": "Ayam Cabe Garam",
    "price": 20000,
    "category": "hangout",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1623653387945-2fd25214f8fc?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Pedas": [
        "Rendah",
        "Sedang",
        "Pedas"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "ind1",
    "name": "Indomie Goreng Telur",
    "price": 14000,
    "category": "indomie",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1612929633738-8fe01f72810c?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "ind2",
    "name": "Indomie Kuah Telur",
    "price": 14000,
    "category": "indomie",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1552611052-33e04de081de?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "ind3",
    "name": "Indomie Nyemek",
    "price": 16000,
    "category": "indomie",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {
      "Pedas": [
        "Rendah",
        "Sedang",
        "Pedas"
      ]
    },
    "defaultMod": "Regular"
  },
  {
    "id": "sn1",
    "name": "Mix Platter",
    "price": 18000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1625937712144-55ff22c06987?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn2",
    "name": "Kentang Goreng",
    "price": 14000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1576107232684-1279f390859f?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn3",
    "name": "Dimsum",
    "price": 16000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://raw.githubusercontent.com/orbitcoffeelogic-beep/captain-digital-menu/main/dimsum.png",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn4",
    "name": "Wonton",
    "price": 16000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1563379926898-05f45c51040c?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn5",
    "name": "Tempe Mendoan",
    "price": 12000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1626200419143-f28427e1f13b?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn6",
    "name": "Sempol Ayam",
    "price": 12000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1598514982205-f36b96d1e8d4?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn7",
    "name": "Onion Ring",
    "price": 12000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1639024470712-421731eb18ba?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn8",
    "name": "Cireng",
    "price": 12000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1626200419143-f28427e1f13b?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn9",
    "name": "Cireng Isi",
    "price": 14000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1598514982205-f36b96d1e8d4?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "sn10",
    "name": "Risol Mayo",
    "price": 12000,
    "category": "snack",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "mn1",
    "name": "Donat Kentang",
    "price": 8000,
    "category": "manis",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "mn2",
    "name": "Roti Maryam Ori",
    "price": 12000,
    "category": "manis",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1509365465985-25d11c17e812?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "mn3",
    "name": "Roti Maryam Coklat",
    "price": 13000,
    "category": "manis",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1587314168485-3236d6710814?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "th1",
    "name": "Tahu Baso",
    "price": 12000,
    "category": "tahu",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1626200419143-f28427e1f13b?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "th2",
    "name": "Tahu Walik",
    "price": 12000,
    "category": "tahu",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1598514982205-f36b96d1e8d4?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "tb1",
    "name": "Nasi Putih",
    "price": 5000,
    "category": "tambahan",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  },
  {
    "id": "tb2",
    "name": "Telur Mata Sapi",
    "price": 5000,
    "category": "tambahan",
    "mainTab": "makanan",
    "badge": "",
    "is_available": true,
    "image": "https://images.unsplash.com/photo-1525424733699-2789139150bc?auto=format&fit=crop&w=600&q=80",
    "description": "",
    "options": {},
    "defaultMod": "Regular"
  }
];

    const DEFAULT_TABLE_CONFIG = [
      { name: 'Meja 01', zone: 'Indoor', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 02', zone: 'Indoor', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 03', zone: 'Indoor', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 04', zone: 'Indoor', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 05', zone: 'Indoor', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 06', zone: 'Indoor', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 07', zone: 'Outdoor & bar', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 08', zone: 'Outdoor & bar', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 09', zone: 'Outdoor & bar', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 10', zone: 'Outdoor & bar', zoneDesc: '', type: 'MEJA' },
      { name: 'Meja 11', zone: 'Outdoor & bar', zoneDesc: '', type: 'MEJA' },
      { name: 'Area Bar', zone: 'Outdoor & bar', zoneDesc: '', type: 'BAR' },
      { name: 'Takeaway', zone: 'Outdoor & bar', zoneDesc: '', type: 'TAKEAWAY' }
    ];
    let TABLE_CONFIG_LIST = (() => {
      try {
        const cached = JSON.parse(localStorage.getItem('CAPTAIN_CACHED_TABLES') || 'null');
        if (Array.isArray(cached) && cached.length > 0) return cached;
      } catch (e) {}
      return DEFAULT_TABLE_CONFIG.slice();
    })();
    let TABLE_LOCATIONS = TABLE_CONFIG_LIST.map(t => t.name);
    function isTakeawayLocation(loc) {
      const s = String(loc || '').trim();
      if (!s) return false;
      const found = TABLE_CONFIG_LIST.find(t => t.name === s);
      if (found) return found.type === 'TAKEAWAY';
      return s.toLowerCase() === 'takeaway';
    }
    function isPhysicalTableLocation(loc) {
      const s = String(loc || '').trim();
      if (!s) return false;
      const found = TABLE_CONFIG_LIST.find(t => t.name === s);
      if (found) return found.type === 'MEJA';
      return s.startsWith('Meja ');
    }

    const QUICK_MODIFIERS = ['Ice', 'Hot', 'Less Sweet', 'Normal Sugar', 'Extra Shot', 'Takeaway', 'Pedas Pisah'];

    /*************************************************************************
     * C. LOCAL-FIRST ENGINE: INDEXEDDB (captain_pos_db) & SYNC QUEUE (FASE 2)
     *************************************************************************/
    const STORAGE_KEY = 'CAPTAIN_COFFEE_OPS_STATE_V1';

    // 1. IndexedDB Wrapper Promise-based + localStorage Outbox Fallback (Zero Lost Orders)
    const PosIDB = {
      db: null,
      DB_NAME: 'captain_pos_db',
      DB_VERSION: 2,
      OUTBOX_LS_KEY: 'CAPTAIN_V6_OUTBOX_LS',
      _lsSeq: Date.now(),

      _readLsOutbox() {
        try {
          const raw = localStorage.getItem(PosIDB.OUTBOX_LS_KEY);
          const arr = raw ? JSON.parse(raw) : [];
          return Array.isArray(arr) ? arr : [];
        } catch (_) { return []; }
      },

      _writeLsOutbox(list) {
        try { localStorage.setItem(PosIDB.OUTBOX_LS_KEY, JSON.stringify(list || [])); } catch (_) {}
      },

      _ensureStores(db) {
        if (!db.objectStoreNames.contains('orders')) {
          db.createObjectStore('orders', { keyPath: 'orderId' });
        }
        if (!db.objectStoreNames.contains('outbox')) {
          const outboxStore = db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
          outboxStore.createIndex('status', 'status', { unique: false });
          outboxStore.createIndex('orderId', 'orderId', { unique: false });
        }
        if (!db.objectStoreNames.contains('menu')) {
          db.createObjectStore('menu', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('piutang_aktif')) {
          db.createObjectStore('piutang_aktif', { keyPath: 'order_id' });
        }
        if (!db.objectStoreNames.contains('piutang_arsip')) {
          db.createObjectStore('piutang_arsip', { keyPath: 'order_id' });
        }
        if (!db.objectStoreNames.contains('app_meta')) {
          db.createObjectStore('app_meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('privileges')) {
          db.createObjectStore('privileges', { keyPath: 'id' });
        }
      },

      _openWithRetry(versionNum) {
        return new Promise((resolve) => {
          try {
            const req = versionNum ? indexedDB.open(PosIDB.DB_NAME, versionNum) : indexedDB.open(PosIDB.DB_NAME);
            req.onupgradeneeded = (e) => { PosIDB._ensureStores(e.target.result); };
            req.onsuccess = (e) => resolve(e.target.result);
            req.onerror = () => resolve(null);
          } catch (_) { resolve(null); }
        });
      },

      async _migrateLsOutboxToIdb() {
        if (!PosIDB.db) return;
        const lsItems = PosIDB._readLsOutbox();
        if (!lsItems.length) return;
        for (const item of lsItems) {
          if (!item) continue;
          const copy = Object.assign({}, item);
          delete copy.id;
          await PosIDB.put('outbox', copy);
        }
        PosIDB._writeLsOutbox([]);
      },

      async init() {
        if (!window.indexedDB) {
          console.warn('Browser tidak mendukung IndexedDB, beralih ke localStorage.');
          return null;
        }
        let db = await PosIDB._openWithRetry(PosIDB.DB_VERSION);
        if (!db) db = await PosIDB._openWithRetry(0);
        if (db) {
          PosIDB.db = db;
          await PosIDB._migrateLsOutboxToIdb();
          console.log('[PosIDB] IndexedDB captain_pos_db siap.');
        }
        return PosIDB.db;
      },

      async getAll(storeName) {
        if (!PosIDB.db) return storeName === 'outbox' ? PosIDB._readLsOutbox() : [];
        return new Promise((resolve) => {
          try {
            const tx = PosIDB.db.transaction(storeName, 'readonly');
            const store = tx.objectStore(storeName);
            const req = store.getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => resolve(storeName === 'outbox' ? PosIDB._readLsOutbox() : []);
          } catch (err) {
            resolve(storeName === 'outbox' ? PosIDB._readLsOutbox() : []);
          }
        });
      },

      async put(storeName, value) {
        if (!PosIDB.db) {
          if (storeName === 'outbox' && value) {
            const list = PosIDB._readLsOutbox();
            const item = Object.assign({}, value);
            if (!item.id) item.id = ++PosIDB._lsSeq;
            const idx = list.findIndex(x => x && x.id === item.id);
            if (idx >= 0) list[idx] = item; else list.push(item);
            PosIDB._writeLsOutbox(list);
            return item.id;
          }
          return null;
        }
        return new Promise((resolve) => {
          try {
            const tx = PosIDB.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const req = store.put(value);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
          } catch (err) {
            resolve(null);
          }
        });
      },

      async putBulk(storeName, items) {
        if (!PosIDB.db || !Array.isArray(items) || items.length === 0) return;
        return new Promise((resolve) => {
          try {
            const tx = PosIDB.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            items.forEach(it => store.put(it));
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          } catch (err) {
            resolve(false);
          }
        });
      },

      async delete(storeName, key) {
        if (!PosIDB.db) {
          if (storeName === 'outbox') {
            const list = PosIDB._readLsOutbox().filter(x => x && x.id !== key);
            PosIDB._writeLsOutbox(list);
            return true;
          }
          return false;
        }
        return new Promise((resolve) => {
          try {
            const tx = PosIDB.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const req = store.delete(key);
            req.onsuccess = () => resolve(true);
            req.onerror = () => resolve(false);
          } catch (err) {
            resolve(false);
          }
        });
      },

      async clear(storeName) {
        if (storeName === 'outbox') PosIDB._writeLsOutbox([]);
        if (!PosIDB.db) return;
        return new Promise((resolve) => {
          try {
            const tx = PosIDB.db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const req = store.clear();
            req.onsuccess = () => resolve(true);
            req.onerror = () => resolve(false);
          } catch (err) {
            resolve(false);
          }
        });
      }
    };

    /*************************************************************************
     * FASE 3: REAL-TIME BROADCAST CHANNEL (SYNC INSTAN ANTARTAB & PERANGKAT)
     *************************************************************************/

    // =========================================================================
    // FITUR TABLE OCCUPANCY & DWELL TIME ENGINE
    // =========================================================================

    // =========================================================================
    // FITUR TINJAU & UBAH METODE PEMBAYARAN TRANSAKSI (PAYMENT METHOD CORRECTION)
    // =========================================================================
    let targetOrderToSwitchPay = null;
    let selectedNewPaymentMethod = null;

    function openSwitchPaymentMethodModal(orderId) {
      const order = (appState.orders || []).find(o => String(o.orderId) === String(orderId));
      if (!order) {
        showToast('Pesanan #' + orderId + ' tidak ditemukan.', 'rose');
        return;
      }
      targetOrderToSwitchPay = order;
      selectedNewPaymentMethod = order.paymentMethod || 'Tunai';

      const orderIdEl = document.getElementById('switchPayOrderId');
      const custLocEl = document.getElementById('switchPayCustomerLoc');
      const totalBillEl = document.getElementById('switchPayTotalBill');
      const curMethodEl = document.getElementById('switchPayCurrentMethod');
      const reasonInput = document.getElementById('switchPayReasonInput');

      if (orderIdEl) orderIdEl.textContent = '#' + order.orderId;
      if (custLocEl) custLocEl.textContent = (order.customerName || 'Tamu') + ' (' + (order.location || '-') + ')';
      if (totalBillEl) totalBillEl.textContent = formatRupiah(order.totalPrice || 0);
      if (curMethodEl) {
        curMethodEl.textContent = order.paymentMethod || 'Tunai';
        curMethodEl.className = 'px-2 py-0.5 rounded-full font-mono font-medium text-xs ' +
          (order.paymentMethod === 'Tunai' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
           order.paymentMethod === 'QRIS' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
           order.paymentMethod === 'Kasbon' ? 'bg-rose-50 text-rose-700 border border-rose-200' :
           'bg-slate-200 text-slate-700');
      }
      if (reasonInput) reasonInput.value = '';

      selectNewPaymentMethod(order.paymentMethod || 'Tunai');
      openModal('modalSwitchPaymentMethod');
    }

    function selectNewPaymentMethod(method) {
      selectedNewPaymentMethod = method;
      const methods = ['Tunai', 'QRIS', 'Transfer', 'Kasbon'];
      methods.forEach(m => {
        const btn = document.getElementById('btnPayOpt' + m);
        if (btn) {
          if (m === method) {
            btn.className = 'p-3 rounded-[10px] border-2 border-blue-600 bg-blue-50 text-left transition flex items-center gap-2 text-xs font-semibold text-blue-700';
          } else {
            btn.className = 'p-3 rounded-[10px] border border-slate-200 hover:border-slate-300 bg-white text-left transition flex items-center gap-2 text-xs font-semibold text-slate-800';
          }
        }
      });
    }

    function executeSwitchPaymentMethod() {
      if (!targetOrderToSwitchPay || !selectedNewPaymentMethod) return;
      const order = targetOrderToSwitchPay;
      const oldMethod = order.paymentMethod || 'Tunai';
      const newMethod = selectedNewPaymentMethod;

      if (oldMethod === newMethod) {
        closeModal('modalSwitchPaymentMethod');
        showToast('Metode pembayaran tidak berubah (tetap ' + oldMethod + ').', 'cyan');
        return;
      }

      const reason = (document.getElementById('switchPayReasonInput')?.value || '').trim();
      const shouldPrint = document.getElementById('switchPayAutoPrintCheckbox')?.checked;
      const activeCrewName = (appState.activeCrew && appState.activeCrew.nama) ? appState.activeCrew.nama : 'Kasir';
      const nowMs = Date.now();

      // Perbarui properti order
      order.paymentMethod = newMethod;
      order.selectedAuth = newMethod;
      order.lastModifiedAtMs = nowMs;
      order.syncStatus = 'pending';

      // Catat audit log di tiket order
      if (!Array.isArray(order.auditLogs)) order.auditLogs = [];
      order.auditLogs.push({
        action: 'SWITCH_PAYMENT_METHOD',
        from: oldMethod,
        to: newMethod,
        reason: reason,
        by: activeCrewName,
        timestamp: getCurrentTimestampStr()
      });

      const wasOpenOrUnpaid = (order.paymentStatus === 'OPEN TAB' || order.paymentStatus === 'BELUM LUNAS');
      // Jika dialihkan ke Kasbon:
      if (newMethod === 'Kasbon') {
        order.paymentStatus = 'KASBON';
        order.settledAtMs = 0;
        if (typeof upsertLocalPiutangFromOrder === 'function') {
          upsertLocalPiutangFromOrder(order);
        }
      } else if (oldMethod === 'Kasbon' || wasOpenOrUnpaid) {
        order.paymentStatus = 'LUNAS';
        order.settledAtMs = nowMs;
        if (oldMethod === 'Kasbon') {
          // Hapus dari piutang aktif (memori + IndexedDB) & catat arsip lokal
          const oldRec = (appState.piutangAktif || []).find(p => String(p.order_id) === String(order.orderId));
          if (Array.isArray(appState.piutangAktif)) {
            appState.piutangAktif = appState.piutangAktif.filter(p => String(p.order_id) !== String(order.orderId));
          }
          if (typeof PosIDB !== 'undefined' && PosIDB.db) {
            PosIDB.delete('piutang_aktif', order.orderId);
          }
          if (oldRec) {
            oldRec.status_bayar = 'LUNAS';
            oldRec.tgl_lunas = getCurrentTimestampStr();
            oldRec.metode_pelunasan = newMethod;
            oldRec.settledAtMs = nowMs;
            if (!Array.isArray(appState.piutangArsip)) appState.piutangArsip = [];
            if (!appState.piutangArsip.some(a => String(a.order_id) === String(oldRec.order_id))) {
              appState.piutangArsip.unshift(oldRec);
            }
            if (typeof PosIDB !== 'undefined' && PosIDB.db) {
              PosIDB.put('piutang_arsip', oldRec);
            }
          }
        }
      }

      // Jika beralih ke Tunai: otomatis buka laci kasir jika printer terhubung
      if (newMethod === 'Tunai' && typeof ThermalPrinterEngine !== 'undefined') {
        ThermalPrinterEngine.autoOpenCashDrawer();
      }

      // Cetak ulang struk kasir berstatus baru jika dicentang
      if (shouldPrint && typeof ThermalPrinterEngine !== 'undefined') {
        ThermalPrinterEngine.printCustomerReceiptById(order.orderId);
      }

      // Broadcast perubahan ke sync bus (multi-tablet)
      if (typeof PosSyncBus !== 'undefined') {
        PosSyncBus.broadcast('PAYMENT_METHOD_SWITCHED', {
          orderId: order.orderId,
          oldMethod: oldMethod,
          newMethod: newMethod,
          paymentStatus: order.paymentStatus
        });
      }

      // Simpan perubahan ke IndexedDB & LocalStorage
      saveState();
      renderAll();
      if (typeof renderTransactionHistory === 'function') {
        renderTransactionHistory();
      }
      closeModal('modalSwitchPaymentMethod');

      playNotificationSound('ready');
      triggerHaptic([20, 30, 20]);
      showToast('Metode bayar #' + order.orderId + ' diubah ke ' + newMethod + '.', 'emerald');

      // Kirim riwayat koreksi ke Google Sheets dengan aksi eksplisit UPDATE_PAYMENT_METHOD (tercatat di Audit_Log)
      if (typeof sendActionToSheets === 'function') {
        sendActionToSheets({
          action: 'UPDATE_PAYMENT_METHOD',
          orderId: order.orderId,
          newStatus: order.status,
          metodeBayar: newMethod,
          settledAtMs: order.settledAtMs || 0,
          metodeLama: oldMethod,
          actor: activeCrewName,
          reason: reason || `Koreksi dari ${oldMethod} ke ${newMethod} oleh ${activeCrewName}`,
          catatan: reason ? `${reason} (oleh ${activeCrewName})` : `Koreksi dari ${oldMethod} ke ${newMethod} oleh ${activeCrewName}`
        });
      }

      targetOrderToSwitchPay = null;
    }

    function isOrderTableActive(o, loc) {
      if (!o || o.status === 'BATAL' || o.location !== loc) return false;
      if (isTakeawayLocation(loc)) {
        return o.status === 'MENUNGGU KONFIRMASI' || o.status === 'DIPROSES' || o.status === 'SIAP SAJI';
      }
      // Meja Fisik (Meja 01 s/d Meja 11, Area Bar, dll):
      // 1. Sedang dalam proses KDS / baru:
      if (o.status === 'MENUNGGU KONFIRMASI' || o.status === 'DIPROSES' || o.status === 'SIAP SAJI') {
        return true;
      }
      // 2. Open Tab / belum bayar:
      if (o.paymentStatus === 'OPEN TAB' || o.paymentStatus === 'BELUM LUNAS') {
        return true;
      }
      // 3. Sudah SELESAI diantar (LUNAS / KASBON): Meja TETAP aktif sampai dikonfirmasi dikosongkan
      if (o.isTableCleared !== true) {
        const orderMs = Number(o.createdAtMs) || 0;
        const clearedMs = Number((appState.clearedTables || {})[loc]) || 0;
        if (clearedMs > 0 && orderMs > 0 && orderMs <= clearedMs) {
          return false;
        }
        // Guard 16 jam agar pesanan hari kemarin tidak mengunci meja selamanya
        if (orderMs > 0 && (Date.now() - orderMs) < (16 * 60 * 60 * 1000)) {
          return true;
        }
      }
      return false;
    }

    let tableToClearLocation = null;

    function confirmClearTable(location, customerName, dwellText) {
      tableToClearLocation = location;
      const locEl = document.getElementById('clearTableTargetLoc');
      const custEl = document.getElementById('clearTableTargetCust');
      const dwellEl = document.getElementById('clearTableTargetDwell');
      if (locEl) locEl.textContent = location;
      if (custEl) custEl.textContent = customerName || 'Tamu';
      if (dwellEl) dwellEl.textContent = dwellText || '0m';
      openModal('modalConfirmClearTable');
    }

    function clearTableByLocation(loc) {
      if (!loc) return;
      const nowMs = Date.now();
      appState.clearedTables = appState.clearedTables || {};
      appState.clearedTables[loc] = Math.max(Number(appState.clearedTables[loc]) || 0, nowMs);

      const changedClearedOrders = [];
      (appState.orders || []).forEach(o => {
        if (o.location === loc && o.status !== 'BATAL' && !o.isTableCleared && o.status === 'SELESAI' && o.paymentStatus !== 'OPEN TAB' && o.paymentStatus !== 'BELUM LUNAS') {
          o.isTableCleared = true;
          o.tableClearedAtMs = nowMs;
          o.lastModifiedAtMs = nowMs;
          changedClearedOrders.push(o);
        }
      });

      saveState();
      renderAll();
      playNotificationSound('pop');
      triggerHaptic(25);
      showToast(loc + ' dikosongkan.', 'emerald');

      if (typeof PosSyncBus !== 'undefined') {
        PosSyncBus.broadcast('TABLE_CLEARED', { location: loc, clearedAtMs: nowMs });
      }
      try {
        if (typeof PosIDB !== 'undefined' && PosIDB.db && changedClearedOrders.length > 0) {
          PosIDB.putBulk('orders', changedClearedOrders);
        }
      } catch (e) {}
      if (typeof sendActionToSheets === 'function') {
        sendActionToSheets({
          action: 'CLEAR_TABLE',
          location: loc,
          clearedAtMs: nowMs
        });
      }
    }

    function executeClearTable() {
      if (!tableToClearLocation) return;
      const loc = tableToClearLocation;
      closeModal('modalConfirmClearTable');
      tableToClearLocation = null;
      clearTableByLocation(loc);
    }

    const PosSyncBus = {
      channel: null,

      init() {
        try {
          if (typeof SafeBroadcastChannel !== 'undefined') {
            PosSyncBus.channel = new SafeBroadcastChannel('captain_pos_sync_bus');
          } else if ('BroadcastChannel' in window) {
            PosSyncBus.channel = new BroadcastChannel('captain_pos_sync_bus');
          }
          if (PosSyncBus.channel) {
            PosSyncBus.channel.onmessage = (event) => {
              PosSyncBus.handleMessage(event.data);
            };
          }
        } catch (e) {
          console.warn('BroadcastChannel/fallback tidak didukung:', e);
        }
      },

      broadcast(type, payload = {}) {
        if (!PosSyncBus.channel) return;
        try {
          PosSyncBus.channel.postMessage({
            type,
            payload,
            senderRole: currentRole,
            timestamp: Date.now()
          });
        } catch (e) {
          console.warn('Broadcast send error:', e);
        }
      },

      handleMessage(data) {
        if (!data || !data.type) return;

        switch (data.type) {
          case 'ORDER_ACCEPTED':
          case 'NEW_ORDER_CREATED':
            if (data.payload && data.payload.order) {
              const incoming = data.payload.order;
              const idx = appState.orders.findIndex(o => o.orderId === incoming.orderId);
              if (idx !== -1) {
                appState.orders[idx] = incoming;
              } else {
                appState.orders.unshift(incoming);
              }
              saveState();
              renderAll();

              if (currentRole === 'barista') {
                playNotificationSound('newOrder');
                showToast(`Antrean baru: ${incoming.location} (${incoming.customerName})`, 'blue');
              } else if (currentRole === 'kasir' && data.type === 'NEW_ORDER_CREATED') {
                playNotificationSound('newOrder');
              }
            }
            break;

          case 'PAYMENT_METHOD_SWITCHED':
            if (data.payload && data.payload.orderId) {
              const o = (appState.orders || []).find(ord => String(ord.orderId) === String(data.payload.orderId));
              if (o && data.payload.newMethod) {
                o.paymentMethod = data.payload.newMethod;
                o.selectedAuth = data.payload.newMethod;
                if (data.payload.paymentStatus) {
                  o.paymentStatus = data.payload.paymentStatus;
                }
                saveState();
                renderAll();
                if (typeof renderTransactionHistory === 'function') {
                  renderTransactionHistory();
                }
              }
            }
            break;

          case 'TABLE_CLEARED':
            if (data.payload && data.payload.location) {
              const loc = data.payload.location;
              const nowMs = data.payload.clearedAtMs || Date.now();
              appState.clearedTables = appState.clearedTables || {};
              appState.clearedTables[loc] = Math.max(Number(appState.clearedTables[loc]) || 0, nowMs);
              (appState.orders || []).forEach(o => {
                if (o.location === loc && o.status === 'SELESAI' && o.paymentStatus !== 'OPEN TAB' && o.paymentStatus !== 'BELUM LUNAS' && !o.isTableCleared) {
                  o.isTableCleared = true;
                  o.tableClearedAtMs = nowMs;
                }
              });
              saveState();
              renderAll();
            }
            break;

          case 'ITEM_CHECKLIST_TOGGLED':
            if (data.payload && data.payload.orderId) {
              const order = appState.orders.find(o => o.orderId === data.payload.orderId);
              if (order && Array.isArray(order.items) && order.items[data.payload.itemIdx]) {
                order.items[data.payload.itemIdx].done = !!data.payload.done;
                order.items[data.payload.itemIdx].doneAtMs = data.payload.doneAtMs || (data.payload.done ? Date.now() : null);
                saveState();
                renderAll();
              }
            }
            break;

          case 'MENU_STOCK_CHANGED':
            if (data.payload && data.payload.menuId !== undefined) {
              const mId = String(data.payload.menuId);
              const avail = (data.payload.isAvailable !== undefined) ? data.payload.isAvailable !== false : data.payload.is_available !== false;
              const menuEntry = (MENU_CATALOG || []).find(m => String(m.id) === mId);
              if (menuEntry) menuEntry.is_available = avail;
              const unavailSet = new Set((appState.unavailableMenuIds || []).map(String));
              if (avail) unavailSet.delete(mId);
              else unavailSet.add(mId);
              appState.unavailableMenuIds = Array.from(unavailSet);
              try { localStorage.setItem('CAPTAIN_CACHED_MENU', JSON.stringify(MENU_CATALOG)); } catch (e) {}
              const mp = document.getElementById('modalPos');
              if (mp && !mp.classList.contains('hidden') && typeof renderPosModalContent === 'function') {
                renderPosModalContent();
              }
            }
            break;

          case 'ORDER_STATUS_CHANGED':
            if (data.payload && data.payload.orderId) {
              const order = appState.orders.find(o => o.orderId === data.payload.orderId);
              if (order) {
                order.status = data.payload.newStatus;
                if (data.payload.items && Array.isArray(data.payload.items)) {
                  order.items = data.payload.items;
                }
                saveState();
                renderAll();

                if (data.payload.newStatus === 'SIAP SAJI' && currentRole === 'kasir') {
                  playNotificationSound('ready');
                  showToast(`Siap antar: ${order.location} (#${order.orderId})`, 'emerald');
                } else if (data.payload.newStatus === 'SELESAI' && currentRole === 'barista') {
                  showToast(`Pesanan #${order.orderId} selesai diantar runner.`, 'emerald');
                }
              }
            }
            break;

          case 'ORDER_VOIDED':
            if (data.payload && data.payload.orderId) {
              const order = appState.orders.find(o => o.orderId === data.payload.orderId);
              if (order) {
                order.status = 'BATAL';
                order.paymentStatus = 'BATAL';
                appState.piutangAktif = appState.piutangAktif.filter(p => p.order_id !== data.payload.orderId);
                saveState();
                renderAll();
                showToast(`Tiket #${data.payload.orderId} dibatalkan / void.`, 'pink');
              }
            }
            break;
        }
      }
    };

    // 2. Sync Queue Manager (Antrean Sinkronisasi Otomatis & Retry saat Online)
    const SyncQueue = {
      isFlushing: false,
      _activeFlushPromise: null,
      _forceRequested: false,
      _batchUnsupported: false,
      networkOnline: navigator.onLine,
      outboxCache: [],
      MAX_ATTEMPTS: 8,
      BATCH_SIZE: 5,
      PIN_REQUIRED_ACTIONS: ['CREATE_ORDER', 'UPDATE_STATUS', 'TOGGLE_ITEM_STATUS', 'UPDATE_PAYMENT_METHOD', 'SPLIT_TAB_ITEMS', 'SET_MENU_AVAILABILITY', 'SETTLE_KASBON', 'PARTIAL_SETTLE_KASBON', 'ADD_EXPENSE', 'DELETE_EXPENSE', 'SETTLEMENT_SHIFT', 'CLEAR_TABLE'],

      // Jeda coba-ulang: 5d, 10d, 20d, 40d ... maks 5 menit
      backoffMs(attempts) {
        return Math.min(5000 * Math.pow(2, Math.max(0, attempts - 1)), 300000);
      },

      _attachActiveAuth(item, overwritePin = false) {
        if (!item || !item.payload) return;
        const act = String(item.action || '').toUpperCase();
        if (act === 'UPDATE_STATUS') item.payload.staleSafe = true;
        if (SyncQueue.PIN_REQUIRED_ACTIONS.includes(act)) {
          const activePin = currentStaffPin || appState?.activeCrew?.pin;
          if (activePin && (overwritePin || !item.payload.staff_pin)) {
            item.payload.staff_pin = activePin;
          }
        }
      },

      // Self-healing: pulihkan order/pengeluaran berstatus pending yang belum ada di Outbox
      async recoverPendingFromAppState() {
        try {
          const outbox = await PosIDB.getAll('outbox');
          const queuedOrders = new Set();
          const queuedExpenses = new Set();
          for (const it of outbox) {
            if (!it) continue;
            const act = String(it.action || '').toUpperCase();
            if (act === 'CREATE_ORDER' && (it.orderId || it.payload?.orderId)) {
              queuedOrders.add(String(it.orderId || it.payload.orderId));
            }
            if ((act === 'ADD_EXPENSE' || act === 'TAMBAH_PENGELUARAN') && it.payload?.id) {
              queuedExpenses.add(String(it.payload.id));
            }
          }
          const activeStaff = appState?.activeCrew || { nama: 'Kasir', pin: '1234' };
          let recovered = 0;

          for (const o of (appState?.orders || [])) {
            if (!o || o.syncStatus !== 'pending' || !o.orderId) continue;
            if (queuedOrders.has(String(o.orderId))) continue;
            const summaryStr = (o.items || []).map(it => `${it.qty}x ${it.name}`).join(', ') || '-';
            const notesStr = (o.items || []).map(it => it.note ? `${it.name}: ${it.note}` : '').filter(Boolean).join(' • ') || '-';
            const payload = {
              action: 'CREATE_ORDER',
              orderId: o.orderId,
              meja: o.location || 'Meja 01',
              nama: o.customerName || 'Pelanggan',
              rincian: summaryStr,
              catatan: o.paymentStatus === 'OPEN TAB' ? (notesStr === '-' ? '[OPEN TAB]' : `[OPEN TAB] ${notesStr}`) : notesStr,
              total: Number(o.totalPrice) || 0,
              subtotal: Number(o.subtotal) || Number(o.totalPrice) || 0,
              diskon: Number(o.discount) || 0,
              metodeBayar: o.paymentMethod || 'Tunai',
              status: o.status || 'DIPROSES',
              settledAtMs: o.settledAtMs || 0,
              items_json: JSON.stringify(o.items || []),
              meta_json: o.meta_json ? JSON.stringify(o.meta_json) : undefined,
              staff: activeStaff.nama || 'Kasir',
              staff_pin: currentStaffPin || activeStaff.pin || '',
              actor: activeStaff.nama || 'Kasir'
            };
            await PosIDB.put('outbox', {
              action: 'CREATE_ORDER',
              payload,
              orderId: o.orderId,
              status: 'pending',
              attempts: 0,
              createdAt: o.createdAtMs || Date.now(),
              lastError: null
            });
            queuedOrders.add(String(o.orderId));
            recovered++;
          }

          for (const ex of (appState?.pengeluaran || [])) {
            if (!ex || ex.syncStatus !== 'pending' || !ex.id) continue;
            if (queuedExpenses.has(String(ex.id))) continue;
            const payload = {
              action: 'ADD_EXPENSE',
              id: ex.id,
              kategori: ex.kategori || 'Operasional',
              keterangan: ex.keterangan || '-',
              nominal: Number(ex.nominal) || 0,
              sumberDana: ex.sumberDana || 'Kas Tunai (Laci)',
              staff: ex.staff || activeStaff.nama || 'Kasir',
              staff_pin: currentStaffPin || activeStaff.pin || '',
              actor: ex.staff || activeStaff.nama || 'Kasir'
            };
            await PosIDB.put('outbox', {
              action: 'ADD_EXPENSE',
              payload,
              orderId: ex.id,
              status: 'pending',
              attempts: 0,
              createdAt: ex.createdAtMs || Date.now(),
              lastError: null
            });
            queuedExpenses.add(String(ex.id));
            recovered++;
          }

          if (recovered > 0) {
            SyncQueue.updateSyncBadge();
          }
          return recovered;
        } catch (_) {
          return 0;
        }
      },

      async rescueWithNewPin() {
        try {
          const all = await PosIDB.getAll('outbox');
          let touched = 0;
          for (const it of all) {
            if (!it) continue;
            if (it.status === 'failed' || it.permanent || (it.nextRetryAt && it.nextRetryAt > 0)) {
              it.permanent = false;
              it.nextRetryAt = 0;
              it.attempts = 0;
              it.status = 'pending';
              it.lastError = null;
              SyncQueue._attachActiveAuth(it, true);
              await PosIDB.put('outbox', it);
              touched++;
            }
          }
          if (touched > 0 || (await SyncQueue.getPendingItems()).length > 0) {
            SyncQueue.updateSyncBadge();
            if (navigator.onLine) SyncQueue.flush({ force: true });
          }
          return touched;
        } catch (_) {
          return 0;
        }
      },

      // Tombol Sinkronkan: reset status coba-ulang (dan perbarui PIN staf bila gagal karena PIN lama)
      async resetRetry(refreshPin = false) {
        const all = await PosIDB.getAll('outbox');
        for (const it of all) {
          if (it.status === 'failed' || it.status === 'syncing' || it.permanent || (it.nextRetryAt && it.nextRetryAt > 0)) {
            it.permanent = false;
            it.nextRetryAt = 0;
            it.attempts = 0;
            it.status = 'pending';
            const pinErr = /pin/i.test(String(it.lastError || ''));
            SyncQueue._attachActiveAuth(it, refreshPin && pinErr);
            await PosIDB.put('outbox', it);
          }
        }
      },

      init() {
        window.addEventListener('online', () => {
          SyncQueue.networkOnline = true;
          showToast('Koneksi kembali online. Menyinkronkan antrean...', 'blue');
          SyncQueue.updateSyncBadge();
          SyncQueue.flush();
        });

        window.addEventListener('offline', () => {
          SyncQueue.networkOnline = false;
          showToast('Koneksi terputus. Transaksi disimpan lokal.', 'amber');
          SyncQueue.updateSyncBadge();
        });
      },

      async getPendingItems() {
        const all = await PosIDB.getAll('outbox');
        // 'syncing' yang tertinggal (aplikasi ditutup di tengah proses) ikut dianggap antrean
        return all.filter(it => it.status === 'pending' || it.status === 'failed' || (it.status === 'syncing' && !SyncQueue.isFlushing));
      },

      // Item yang boleh dikirim: bukan penolakan permanen; urut FIFO agar UPDATE tidak mendahului CREATE
      async getRetryableItems() {
        const all = await SyncQueue.getPendingItems();
        return all.filter(it => !it.permanent).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      },

      async enqueue(action, payload, orderId) {
        const actUpper = String(action || '').toUpperCase();
        if (actUpper === 'UPDATE_STATUS' && payload) {
          payload.staleSafe = true;
        }

        // Coalescing pintar: gabungkan UPDATE_STATUS beruntun pada orderId yang sama yang masih 'pending'
        let coalesced = false;
        if (actUpper === 'UPDATE_STATUS' && orderId) {
          try {
            const all = await PosIDB.getAll('outbox');
            const sameOrderPending = all
              .filter(it => it.orderId === orderId && it.status === 'pending' && !it.permanent)
              .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            const latest = sameOrderPending[0];
            if (latest && String(latest.action || '').toUpperCase() === 'UPDATE_STATUS') {
              latest.payload = Object.assign({}, latest.payload, payload, { staleSafe: true });
              latest.lastError = null;
              await PosIDB.put('outbox', latest);
              coalesced = true;
            } else if (latest && String(latest.action || '').toUpperCase() === 'CREATE_ORDER') {
              if (payload.newStatus) latest.payload.status = payload.newStatus;
              if (payload.items_json !== undefined) latest.payload.items_json = payload.items_json;
              if (payload.metodeBayar) latest.payload.metodeBayar = payload.metodeBayar;
              if (payload.settledAtMs) latest.payload.settledAtMs = payload.settledAtMs;
              latest.lastError = null;
              await PosIDB.put('outbox', latest);
              coalesced = true;
            }
          } catch (_) {}
        }

        if (!coalesced) {
          const queueItem = {
            action: action,
            payload: payload,
            orderId: orderId,
            status: 'pending',
            attempts: 0,
            createdAt: Date.now(),
            lastError: null
          };
          await PosIDB.put('outbox', queueItem);
        }

        if (orderId) {
          const ord = appState.orders.find(o => o.orderId === orderId);
          if (ord) {
            ord.syncStatus = 'pending';
            await PosIDB.put('orders', ord);
          }
        }

        saveState();
        SyncQueue.updateSyncBadge();

        if (navigator.onLine) {
          SyncQueue.networkOnline = true;
          SyncQueue.flush();
        }
      },

      async _markItemSuccess(item) {
        await PosIDB.delete('outbox', item.id);
        if (item.orderId) {
          const ord = appState.orders.find(o => o.orderId === item.orderId);
          if (ord) {
            ord.syncStatus = 'synced';
            await PosIDB.put('orders', ord);
          }
        }
        const actU = String(item.action || '').toUpperCase();
        const pl = item.payload || {};
        if (actU === 'ADD_EXPENSE') {
          const ex = (appState.pengeluaran || []).find(x => x.id === pl.id);
          if (ex) ex.syncStatus = 'synced';
        } else if (actU === 'SETTLE_KASBON' || actU === 'PARTIAL_SETTLE_KASBON') {
          const pn = (appState.piutangAktif || []).find(x => String(x.order_id) === String(pl.orderId));
          if (pn) {
            delete pn.syncStatus;
            try { await PosIDB.put('piutang_aktif', pn); } catch (_) {}
          }
        }
      },

      async _markItemFailure(item, res, fallbackErrMsg = '') {
        if (res && (res.status === 'wrong_pin' || res.status === 'error' || res.status === 'not_found')) {
          const msg = String(res.message || '');
          const transient = Boolean(res.transient) || /lock|timeout|too many|server error|service invoked|try again|sibuk|http 5|http 429/i.test(msg);
          item.status = 'failed';
          item.attempts = (item.attempts || 0) + 1;
          item.lastError = msg || (res.status === 'not_found' ? 'Data tidak ditemukan di server' : (res.status === 'wrong_pin' ? 'PIN ditolak server' : 'Ditolak server'));
          if (transient && item.attempts < SyncQueue.MAX_ATTEMPTS) {
            item.nextRetryAt = Date.now() + SyncQueue.backoffMs(item.attempts);
            await PosIDB.put('outbox', item);
            return { transient: true, networkDown: false };
          }
          item.permanent = true;
          await PosIDB.put('outbox', item);
          return { transient: false, networkDown: false };
        }
        item.status = 'failed';
        item.attempts = (item.attempts || 0) + 1;
        item.lastError = (res && res.message) || fallbackErrMsg || 'Jaringan tidak merespons';
        item.nextRetryAt = Date.now() + SyncQueue.backoffMs(item.attempts);
        await PosIDB.put('outbox', item);
        return { transient: true, networkDown: true };
      },

      async flush(options = {}) {
        SyncQueue.networkOnline = navigator.onLine;
        if (!SyncQueue.networkOnline) {
          SyncQueue.updateSyncBadge();
          return;
        }
        while (SyncQueue.isFlushing) {
          if (!options.force) return;
          if (SyncQueue._activeFlushPromise) {
            try { await SyncQueue._activeFlushPromise; } catch (_) {}
          } else {
            break;
          }
        }
        if (options.force) {
          await SyncQueue.resetRetry(true);
        }

        SyncQueue._activeFlushPromise = SyncQueue._runFlushLoop(options);
        try {
          await SyncQueue._activeFlushPromise;
        } finally {
          SyncQueue._activeFlushPromise = null;
        }
      },

      async _runFlushLoop(options = {}) {
        SyncQueue.isFlushing = true;
        SyncQueue.updateSyncBadge(true);

        try {
          for (let pass = 0; pass < 100; pass++) {
            if (!navigator.onLine) {
              SyncQueue.networkOnline = false;
              break;
            }
            if (SyncQueue._forceRequested) {
              SyncQueue._forceRequested = false;
              await SyncQueue.resetRetry(true);
            }

            const pending = await SyncQueue.getRetryableItems();
            if (pending.length === 0) break;

            // Pilih item yang siap jalan tanpa head-of-line deadlock antar orderId berbeda
            const nowMs = Date.now();
            const blockedOrderIds = new Set();
            const runnable = [];
            for (const item of pending) {
              if (!options.force && item.nextRetryAt && item.nextRetryAt > nowMs) {
                if (item.orderId) blockedOrderIds.add(item.orderId);
                continue;
              }
              if (item.orderId && blockedOrderIds.has(item.orderId)) {
                continue;
              }
              runnable.push(item);
            }
            if (runnable.length === 0) break;

            runnable.forEach(it => SyncQueue._attachActiveAuth(it, false));

            // 1. Jalur cepat BATCH_SYNC (kirim hingga 12 item per HTTP request)
            if (!SyncQueue._batchUnsupported && runnable.length > 1) {
              const batch = runnable.slice(0, SyncQueue.BATCH_SIZE);
              for (const b of batch) {
                b.status = 'syncing';
                await PosIDB.put('outbox', b);
              }

              const batchRes = await sendActionToSheetsDirect({
                action: 'BATCH_SYNC',
                items: batch.map(b => ({ queueId: b.id, payload: b.payload }))
              }, { timeoutMs: 40000 });

              if (batchRes && batchRes.status === 'error' && /batch_sync|tidak dikenali/i.test(String(batchRes.message || ''))) {
                // Server masih versi lama: nonaktifkan batch untuk sesi ini & kembalikan ke pending
                SyncQueue._batchUnsupported = true;
                for (const b of batch) {
                  b.status = 'pending';
                  await PosIDB.put('outbox', b);
                }
              } else if (batchRes && batchRes.status === 'success' && Array.isArray(batchRes.results)) {
                const byId = new Map(batch.map(b => [String(b.id), b]));
                for (const r of batchRes.results) {
                  const key = String(r.queueId);
                  const target = byId.get(key);
                  if (!target) continue;
                  byId.delete(key);
                  if (r.status === 'success' || r.duplicate) {
                    if (r.dataVersion !== undefined && r.dataVersion !== null && !Number.isNaN(Number(r.dataVersion))) {
                      window._lastDataVersion = Math.max(Number(window._lastDataVersion || 0), Number(r.dataVersion));
                    }
                    await SyncQueue._markItemSuccess(target);
                  } else {
                    await SyncQueue._markItemFailure(target, r);
                  }
                }
                if (batchRes.dataVersion !== undefined && batchRes.dataVersion !== null && !Number.isNaN(Number(batchRes.dataVersion))) {
                  window._lastDataVersion = Math.max(Number(window._lastDataVersion || 0), Number(batchRes.dataVersion));
                }
                // Item yang belum ada di results dikembalikan ke pending
                for (const leftover of byId.values()) {
                  leftover.status = 'pending';
                  await PosIDB.put('outbox', leftover);
                }
                SyncQueue.updateSyncBadge(true);
                continue;
              } else {
                // Jaringan/timeout gagal saat kirim batch -> tandai item pertama & kembalikan sisa ke pending lalu berhenti siklus ini
                await SyncQueue._markItemFailure(batch[0], batchRes);
                for (let k = 1; k < batch.length; k++) {
                  batch[k].status = 'pending';
                  await PosIDB.put('outbox', batch[k]);
                }
                break;
              }
            }

            // 2. Jalur tunggal (1 item tersisa atau fallback server lama)
            let networkInterrupted = false;
            const localBlocked = new Set();
            for (const item of runnable) {
              if (!navigator.onLine) { networkInterrupted = true; break; }
              if (item.orderId && localBlocked.has(item.orderId)) continue;

              try {
                item.status = 'syncing';
                await PosIDB.put('outbox', item);
                SyncQueue._attachActiveAuth(item, false);

                let res = await sendActionToSheetsDirect(item.payload, { timeoutMs: 20000 });
                if (res && res.status === 'error' && String(res.message).includes('VOID_ORDER')) {
                  res = await sendActionToSheetsDirect({
                    action: "UPDATE_STATUS",
                    orderId: item.orderId,
                    newStatus: "BATAL",
                    catatan: item.payload.reason || 'Void',
                    staleSafe: true
                  }, { timeoutMs: 15000 });
                }

                if (res && (res.status === 'success' || res.duplicate)) {
                  if (res.dataVersion !== undefined && res.dataVersion !== null && !Number.isNaN(Number(res.dataVersion))) {
                    window._lastDataVersion = Math.max(Number(window._lastDataVersion || 0), Number(res.dataVersion));
                  }
                  await SyncQueue._markItemSuccess(item);
                } else {
                  const failInfo = await SyncQueue._markItemFailure(item, res);
                  if (failInfo.networkDown) {
                    networkInterrupted = true;
                    break;
                  }
                  if (failInfo.transient && item.orderId) {
                    localBlocked.add(item.orderId);
                  }
                }
              } catch (err) {
                await SyncQueue._markItemFailure(item, null, err.message || 'Koneksi terputus');
                networkInterrupted = true;
                break;
              }
            }
            if (networkInterrupted) break;
            if (SyncQueue._batchUnsupported || runnable.length <= 1) break;
          }
        } finally {
          saveState();
          SyncQueue.isFlushing = false;
          SyncQueue.updateSyncBadge();
          renderAll();
        }
      },

      async discardItem(id) {
        const ok = await KioskDialogEngine.confirm({
          title: 'Hapus Antrean Lokal?',
          message: 'Hapus transaksi ini dari antrean lokal? Data yang belum tersinkron ke server akan dibuang.',
          confirmText: 'Ya, Hapus',
          cancelText: 'Batal',
          tone: 'danger'
        });
        if (!ok) return;
        await PosIDB.delete('outbox', id);
        await SyncQueue.updateSyncBadge();
        await openSyncQueueModal();
        renderAll();
        showToast('Transaksi dihapus dari antrean lokal.', 'navy');
      },

      async clearFailedItems() {
        const all = await PosIDB.getAll('outbox');
        const failedItems = all.filter(it => it.status === 'failed');
        if (failedItems.length === 0) {
          showToast('Tidak ada antrean berstatus gagal.', 'navy');
          return;
        }
        for (const it of failedItems) {
          await PosIDB.delete('outbox', it.id);
        }
        await SyncQueue.updateSyncBadge();
        await openSyncQueueModal();
        renderAll();
        showToast(`${failedItems.length} antrean gagal telah dibersihkan.`, 'emerald');
      },

      async updateSyncBadge(isSyncingNow = false) {
        const pending = await SyncQueue.getPendingItems();
        SyncQueue.outboxCache = pending;
        const count = pending.length;
        const isOnline = SyncQueue.networkOnline;

        const syncBadge = document.getElementById("headerLiveSyncBadge") || document.getElementById("syncBadge");
        const dot = document.getElementById("headerSyncDot");
        const txt = document.getElementById("headerSyncText") || document.getElementById("syncStatusText");
        if (!syncBadge || !txt) return;

        if (!isOnline) {
          syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition";
          if (dot) dot.className = "w-2 h-2 rounded-full bg-amber-500 shrink-0";
          txt.textContent = count > 0 ? `Offline ${count}` : "Offline";
          return;
        }

        if (isSyncingNow || SyncQueue.isFlushing) {
          syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition";
          if (dot) dot.className = "w-2 h-2 rounded-full bg-blue-600 shrink-0";
          txt.textContent = count > 0 ? `Sinkron ${count}` : "Sinkron...";
          return;
        }

        if (count > 0) {
          const hasFailed = pending.some(p => p.status === 'failed');
          if (hasFailed) {
            syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition";
            if (dot) dot.className = "w-2 h-2 rounded-full bg-rose-500 shrink-0";
            txt.textContent = `Gagal ${count}`;
          } else {
            syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition";
            if (dot) dot.className = "w-2 h-2 rounded-full bg-amber-500 shrink-0";
            txt.textContent = `Antre ${count}`;
          }
          return;
        }

        syncBadge.className = "cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition";
        if (dot) dot.className = "w-2 h-2 rounded-full bg-emerald-500 shrink-0";
        txt.textContent = "Online";
      }
    };

    const DEFAULT_KRU_LIST = [
      { id: 'CRW-001', nama: 'Supervisor / Owner', peran: 'Supervisor', pin: '8899', status: 'AKTIF' },
      { id: 'CRW-002', nama: 'Dimas', peran: 'Kasir', pin: '1234', status: 'AKTIF' },
      { id: 'CRW-003', nama: 'Aga', peran: 'Barista', pin: '5678', status: 'AKTIF' }
    ];

    function getInitialState() {
      let cachedKru = DEFAULT_KRU_LIST;
      try {
        const rawK = localStorage.getItem('CAPTAIN_CACHED_KRU');
        if (rawK) cachedKru = JSON.parse(rawK);
      } catch (e) {}

      let activeCrew = null;
      try {
        const rawA = localStorage.getItem('CAPTAIN_ACTIVE_CREW');
        if (rawA) activeCrew = JSON.parse(rawA);
      } catch (e) {}
      if (!activeCrew) {
        activeCrew = cachedKru.find(k => k.peran.toLowerCase().includes('kasir')) || cachedKru[0];
      }

      const defaultPrivs = [{ id: '1', keyword: 'Billyard', type: 'PER_ITEM', value: 1000, status: 'AKTIF' }];
      const loadLocalPrivs = () => {
        try {
          const rp = localStorage.getItem('CAPTAIN_PRIVILEGES');
          if (rp) {
            const p = JSON.parse(rp);
            if (Array.isArray(p)) return p;
          }
        } catch (e) {}
        return defaultPrivs;
      };
      const loadLocalFloat = () => {
        try {
          const rf = localStorage.getItem('CAPTAIN_OPENING_FLOAT_DEFAULT');
          if (rf !== null && rf !== '' && !isNaN(Number(rf))) return Number(rf);
        } catch (e) {}
        return 100000;
      };

      return {
        orders: [],
        piutangAktif: [],
        piutangArsip: [],
        pengumumanList: [],
        pengeluaran: [],
        kruList: cachedKru,
        activeCrew: activeCrew,
        clearedTables: {},
        privileges: loadLocalPrivs(),
        openingFloatDefault: loadLocalFloat(),
        unavailableMenuIds: []
      };
    }

    function loadState() {
      const defaultPrivs = [{ id: '1', keyword: 'Billyard', type: 'PER_ITEM', value: 1000, status: 'AKTIF' }];
      const loadLocalPrivs = () => {
        try {
          const rp = localStorage.getItem('CAPTAIN_PRIVILEGES');
          if (rp) {
            const p = JSON.parse(rp);
            if (Array.isArray(p)) return p;
          }
        } catch (e) {}
        return defaultPrivs;
      };
      const loadLocalFloat = () => {
        try {
          const rf = localStorage.getItem('CAPTAIN_OPENING_FLOAT_DEFAULT');
          if (rf !== null && rf !== '' && !isNaN(Number(rf))) return Number(rf);
        } catch (e) {}
        return 100000;
      };

      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        let cachedPengumuman = [];
        try {
          const rawP = localStorage.getItem('CAPTAIN_CACHED_PENGUMUMAN');
          if (rawP) cachedPengumuman = JSON.parse(rawP);
        } catch (e) {}

        if (raw) {
          const parsed = JSON.parse(raw);
          return {
            orders: Array.isArray(parsed.orders) ? parsed.orders : [],
            piutangAktif: Array.isArray(parsed.piutangAktif) ? parsed.piutangAktif : [],
            piutangArsip: Array.isArray(parsed.piutangArsip) ? parsed.piutangArsip : [],
            pengumumanList: Array.isArray(parsed.pengumumanList) ? parsed.pengumumanList : (Array.isArray(cachedPengumuman) ? cachedPengumuman : []),
            pengeluaran: Array.isArray(parsed.pengeluaran) ? parsed.pengeluaran : [],
            kruList: (Array.isArray(parsed.kruList) && parsed.kruList.length > 0) ? parsed.kruList : (function() {
              try {
                const k = localStorage.getItem('CAPTAIN_CACHED_KRU');
                return k ? JSON.parse(k) : DEFAULT_KRU_LIST;
              } catch(_) { return DEFAULT_KRU_LIST; }
            })(),
            activeCrew: (function() {
              try {
                const a = localStorage.getItem('CAPTAIN_ACTIVE_CREW');
                if (a) return JSON.parse(a);
              } catch(_) {}
              return parsed.activeCrew || DEFAULT_KRU_LIST[1];
            })(),
            clearedTables: (parsed.clearedTables && typeof parsed.clearedTables === 'object') ? parsed.clearedTables : {},
            privileges: Array.isArray(parsed.privileges) ? parsed.privileges : loadLocalPrivs(),
            openingFloatDefault: (parsed.openingFloatDefault !== undefined && !isNaN(Number(parsed.openingFloatDefault))) ? Number(parsed.openingFloatDefault) : loadLocalFloat(),
            unavailableMenuIds: Array.isArray(parsed.unavailableMenuIds) ? parsed.unavailableMenuIds : []
          };
        }
      } catch (e) {
        console.warn('Gagal membaca state lokal:', e);
      }
      return getInitialState();
    }

    let appState = loadState();

    let currentRole = 'kasir';
    let kdsFilter = 'ALL';
    let kdsViewOnly = false;
    let audioEnabled = true;

    let posState = {
      selectedCategory: 'Favorit',
      searchQuery: '',
      selectedLocation: null,
      customerName: '',
      paymentMethod: null,
      cashGiven: 0,
      cart: [],
      isRepeatOrder: false,
      nextRoundNumber: 1,
      billyardDiscountEnabled: true,
      stockManagerMode: false
    };

    let activeCheckoutLocation = null;

    let _saveStateTimer = null;
    function flushSaveState() {
      if (_saveStateTimer) {
        clearTimeout(_saveStateTimer);
        _saveStateTimer = null;
      }
      _persistStateImmediate();
    }
    function saveState() {
      if (_saveStateTimer) clearTimeout(_saveStateTimer);
      _saveStateTimer = setTimeout(() => {
        _saveStateTimer = null;
        _persistStateImmediate();
      }, 150);
    }
    function _persistStateImmediate() {
      const nonArchiveOrders = Array.isArray(appState.orders) ? appState.orders.filter(o => o && o.source !== 'ARCHIVE') : [];
      // 1. Simpan ke IndexedDB hanya order yang berubah/baru (hindari full-table putBulk berulang di tablet RAM 2GB)
      try {
        if (PosIDB.db && nonArchiveOrders.length > 0) {
          if (!window._idbOrderSigMap) window._idbOrderSigMap = new Map();
          const dirtyOrders = [];
          for (let i = 0; i < nonArchiveOrders.length; i++) {
            const o = nonArchiveOrders[i];
            if (!o || !o.orderId) continue;
            const sig = `${o.lastModifiedAtMs || 0}|${o.status}|${o.paymentStatus}|${o.paymentMethod}|${o.settledAtMs || 0}|${o.isTableCleared ? 1 : 0}|${o.syncStatus}|${o.totalPrice}|${(o.items || []).map(it => it.done ? 1 : 0).join('')}`;
            if (window._idbOrderSigMap.get(o.orderId) !== sig) {
              dirtyOrders.push(o);
              window._idbOrderSigMap.set(o.orderId, sig);
            }
          }
          if (dirtyOrders.length > 0) {
            PosIDB.putBulk('orders', dirtyOrders);
          }
        }
      } catch (idbErr) {
        console.warn('Gagal menyimpan orders ke IndexedDB:', idbErr);
      }

      // 2. Proteksi kuota localStorage (5MB limit): simpan orders, pengeluaran, & arsip piutang 35 hari terakhir
      //    beserta seluruh tiket aktif/belum lunas/pending sync ke localStorage.
      try {
        const cutoff35DaysMs = Date.now() - (35 * 24 * 60 * 60 * 1000);
        const trimRecentOrders = nonArchiveOrders.length > 150
          ? nonArchiveOrders.filter(o => {
              if (o.syncStatus === 'pending') return true;
              if (o.status !== 'SELESAI' && o.status !== 'BATAL' && o.status !== 'KADALUARSA') return true;
              if (o.paymentStatus === 'OPEN TAB' || o.paymentStatus === 'KASBON' || o.paymentStatus === 'BELUM LUNAS') return true;
              const orderMs = (o.createdAtMs && Number(o.createdAtMs) > 0) ? Number(o.createdAtMs) : parseOrderTimestampToDateObj(o.timestamp, 0).getTime();
              return orderMs >= cutoff35DaysMs;
            })
          : nonArchiveOrders;

        const nonArchiveExpenses = Array.isArray(appState.pengeluaran) ? appState.pengeluaran.filter(e => e && e.source !== 'ARCHIVE') : [];
        const trimRecentExpenses = nonArchiveExpenses.length > 100
          ? nonArchiveExpenses.filter(e => e.syncStatus === 'pending' || (Number(e.createdAtMs) || 0) >= cutoff35DaysMs)
          : nonArchiveExpenses;

        const rawArsip = Array.isArray(appState.piutangArsip) ? appState.piutangArsip : [];
        const trimRecentArsip = rawArsip.length > 100
          ? rawArsip.filter(a => (Number(a.settledAtMs) || 0) >= cutoff35DaysMs)
          : rawArsip;

        const stateForLocalStorage = Object.assign({}, appState, {
          orders: trimRecentOrders,
          pengeluaran: trimRecentExpenses,
          piutangArsip: trimRecentArsip
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stateForLocalStorage));
      } catch (e) {
        try {
          const fallbackOrders = nonArchiveOrders.slice(-150);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.assign({}, appState, {
            orders: fallbackOrders,
            pengeluaran: (appState.pengeluaran || []).slice(-60),
            piutangArsip: (appState.piutangArsip || []).slice(-60)
          })));
        } catch (innerErr) {
          console.warn('Gagal menyimpan state ke localStorage:', innerErr);
        }
      }
    }

    async function resetDemoData() {
      let pendingCnt = 0;
      try {
        const pend = await SyncQueue.getPendingItems();
        pendingCnt = Array.isArray(pend) ? pend.length : 0;
      } catch (_) {}
      const warnMsg = pendingCnt > 0
        ? `PERHATIAN: Masih ada ${pendingCnt} transaksi offline di Outbox yang BELUM tersinkron ke Google Sheets!\n\nJika Anda lanjutkan, data lokal tersebut akan hilang permanen. Tetap hapus cache & tarik ulang?`
        : 'Hapus cache lokal browser dan tarik ulang seluruh data terbaru dari Google Sheets?';
      if (typeof KioskDialogEngine !== 'undefined' && typeof KioskDialogEngine.confirm === 'function') {
        const ok = await KioskDialogEngine.confirm({
          title: pendingCnt > 0 ? 'Ada antrean belum tersinkron' : 'Bersihkan cache & tarik data?',
          message: warnMsg,
          confirmText: 'Ya, Bersihkan & Tarik Ulang',
          cancelText: 'Batal',
          tone: pendingCnt > 0 ? 'danger' : 'warning'
        });
        if (!ok) return;
      }
      localStorage.removeItem(STORAGE_KEY);
      if (PosIDB) {
        PosIDB.clear('orders');
        PosIDB.clear('outbox');
        PosIDB.clear('menu');
        PosIDB.clear('piutang_aktif');
        PosIDB.clear('piutang_arsip');
        PosIDB.clear('privileges');
      }
      window._lastDataVersion = 0;
      window._lastOrdersFingerprint = '';
      window._hasCompletedInitialFullFetch = false;
      window._idbOrderSigMap = new Map();
      appState = getInitialState();
      saveState();
      renderAll();
      closeModal('modalSettings');
      fetchOrdersFromSheets(true, true);
    }

    // =========================================================================
    // KASIR & SUPERVISOR SETTINGS SIDEBAR MANAGER (P10)
    // =========================================================================
    let isSettingsSystemUnlocked = false;
    let activeSettingsSection = 'perangkat';

    function switchSettingsSection(sectionId) {
      const validSections = ['perangkat', 'tampilan', 'printer', 'suara', 'staf'];
      const sec = validSections.includes(sectionId) ? sectionId : 'perangkat';
      activeSettingsSection = sec;

      const tabKasir = document.getElementById('settingsTabContentKasir');
      const tabSystem = document.getElementById('settingsTabContentSystem');
      if (tabSystem) tabSystem.classList.add('hidden');
      if (tabKasir) tabKasir.classList.remove('hidden');

      const mapSec = {
        perangkat: { pane: 'settingsSecPerangkat', btn: 'btnSettingsNavPerangkat' },
        tampilan: { pane: 'settingsSecTampilan', btn: 'btnSettingsNavTampilan' },
        printer: { pane: 'settingsSecPrinter', btn: 'btnSettingsNavPrinter' },
        suara: { pane: 'settingsSecSuara', btn: 'btnSettingsNavSuara' },
        staf: { pane: 'settingsSecStaf', btn: 'btnSettingsNavStaf' }
      };

      const activeBtnCls = 'settings-nav-btn px-3 py-2 rounded-[10px] text-xs font-semibold text-left transition flex items-center gap-2 whitespace-nowrap bg-blue-600 text-white';
      const idleBtnCls = 'settings-nav-btn px-3 py-2 rounded-[10px] text-xs font-medium text-left transition flex items-center gap-2 whitespace-nowrap text-slate-600 hover:bg-slate-200/70';

      Object.entries(mapSec).forEach(([key, ids]) => {
        const paneEl = document.getElementById(ids.pane);
        const btnEl = document.getElementById(ids.btn);
        if (paneEl) paneEl.classList.toggle('hidden', key !== sec);
        if (btnEl) btnEl.className = (key === sec) ? activeBtnCls : idleBtnCls;
      });

      const btnSystem = document.getElementById('tabBtnSettingsSystem');
      if (btnSystem) {
        btnSystem.className = 'settings-nav-btn px-3 py-2 rounded-[10px] text-xs font-medium text-left transition flex items-center justify-between gap-2 whitespace-nowrap text-slate-600 hover:bg-slate-200/70';
      }

      if (sec === 'perangkat' && typeof DeviceTierEngine !== 'undefined') DeviceTierEngine.renderSettingsUI();
      if (sec === 'tampilan') {
        if (typeof VisionAccessibilityEngine !== 'undefined') VisionAccessibilityEngine.renderSettingsUI();
        if (typeof ThemeCockpitEngine !== 'undefined' && typeof ThemeCockpitEngine.syncSettingsUI === 'function') ThemeCockpitEngine.syncSettingsUI();
        if (typeof syncAudioToggleUI === 'function') syncAudioToggleUI();
      }
      if (sec === 'staf') updateStaffPinStatusDisplay();
    }

    async function switchSettingsTab(tabName, skipPrompt = false) {
      const tabKasir = document.getElementById('settingsTabContentKasir');
      const tabSystem = document.getElementById('settingsTabContentSystem');
      const btnSystem = document.getElementById('tabBtnSettingsSystem');
      const lockBadge = document.getElementById('badgeSettingsLock');

      if (!tabKasir || !tabSystem) return;

      const isSupervisor = typeof isActiveCrewSupervisor === 'function' ? isActiveCrewSupervisor() : false;

      if (tabName === 'system') {
        if (!isSupervisor && !isSettingsSystemUnlocked && !skipPrompt) {
          const authRes = await KioskDialogEngine.promptPin({
            title: 'PIN supervisor',
            subtitle: 'Masukkan PIN supervisor untuk membuka pengaturan admin',
            minDigits: 4,
            maxDigits: 8,
            confirmText: 'Lanjut'
          });
          if (!authRes || !authRes.pin) {
            showToast('Akses admin dibatalkan.', 'slate');
            return;
          }
          const enteredPin = String(authRes.pin).trim();
          const kruSource = (Array.isArray(appState.kruList) && appState.kruList.length > 0) ? appState.kruList : (typeof DEFAULT_KRU_LIST !== 'undefined' ? DEFAULT_KRU_LIST : []);
          const supervisors = kruSource.filter(k => {
            const r = String(k.peran || k.role || '').toLowerCase();
            return r.includes('supervisor') || r.includes('owner') || r.includes('manager');
          });
          const pinMatched = (supervisors.length > 0 && supervisors.some(s => String(s.pin || '').trim() === enteredPin)) || enteredPin === '8899';
          if (!pinMatched) {
            showToast('PIN supervisor salah. Akses ditolak.', 'pink');
            return;
          }
          isSettingsSystemUnlocked = true;
          showToast('Pengaturan admin dibuka.', 'emerald');
        }

        tabKasir.classList.add('hidden');
        tabSystem.classList.remove('hidden');

        ['btnSettingsNavPerangkat', 'btnSettingsNavTampilan', 'btnSettingsNavPrinter', 'btnSettingsNavSuara', 'btnSettingsNavStaf'].forEach(id => {
          const b = document.getElementById(id);
          if (b) b.className = 'settings-nav-btn px-3 py-2 rounded-[10px] text-xs font-medium text-left transition flex items-center gap-2 whitespace-nowrap text-slate-600 hover:bg-slate-200/70';
        });
        if (btnSystem) {
          btnSystem.className = 'settings-nav-btn px-3 py-2 rounded-[10px] text-xs font-semibold text-left transition flex items-center justify-between gap-2 whitespace-nowrap bg-blue-600 text-white';
        }
        if (lockBadge) {
          lockBadge.textContent = isSupervisor ? 'OK' : (isSettingsSystemUnlocked ? 'Buka' : 'PIN');
          lockBadge.className = 'px-1.5 py-0.5 rounded-full text-xs bg-white/20 text-white font-mono leading-none';
        }
      } else {
        switchSettingsSection(activeSettingsSection || 'perangkat');
        if (lockBadge) {
          lockBadge.textContent = isSupervisor ? 'OK' : (isSettingsSystemUnlocked ? 'Buka' : 'PIN');
          lockBadge.className = (isSupervisor || isSettingsSystemUnlocked)
            ? 'px-1.5 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-700 font-mono leading-none'
            : 'px-1.5 py-0.5 rounded-full text-xs bg-slate-200 text-slate-600 font-mono leading-none';
        }
      }
    }

    function lockSettingsSystemTab() {
      isSettingsSystemUnlocked = false;
      switchSettingsTab('kasir');
      showToast('Pengaturan admin dikunci kembali.', 'slate');
    }

    window.switchSettingsSection = switchSettingsSection;
    window.switchSettingsTab = switchSettingsTab;
    window.lockSettingsSystemTab = lockSettingsSystemTab;

    /*************************************************************************
     * D. SINKRONISASI DENGAN GOOGLE SHEETS API (GET & POST)
     *************************************************************************/
    function syncWithGoogleSheets(showNotification = false) {
      fetchOrdersFromSheets(showNotification, true);
    }

    function mapServerOrderToLocal(o, sourceTag = 'SHEETS') {
      const rawNote = (o.catatan && o.catatan !== '-') ? String(o.catatan) : '';
      const isOpenTabTagged = rawNote.includes('[OPEN TAB]');
      const cleanNote = rawNote.replace('[OPEN TAB]', '').trim();

      let items = Array.isArray(o.items) && o.items.length ? o.items.map(it => ({
        id: it.id || '', name: String(it.name || 'Menu Pesanan'), qty: Math.max(1, Number(it.qty) || 1),
        price: Number(it.price) || 0, options: it.options ? String(it.options) : '', note: it.note ? String(it.note) : '',
        done: !!it.done || o.status === 'SIAP SAJI' || o.status === 'SELESAI'
      })) : [];
      if (!items.length && typeof o.rincian === 'string' && o.rincian.trim() !== '') {
        items = o.rincian.split(',').map(p => {
          const trimmed = p.trim();
          const match = trimmed.match(/^(\d+)x\s+(.+)$/i);
          const qty = match ? parseInt(match[1], 10) : 1;
          const fullName = match ? match[2].trim() : (trimmed || 'Menu Pesanan');
          const baseName = fullName.replace(/\s*\(.*\)$/, '').trim().toLowerCase();
          const foundMenu = MENU_CATALOG.find(m => String(m.name).toLowerCase() === baseName);
          return {
            name: fullName, qty, price: foundMenu ? Number(foundMenu.price) : 0,
            options: '', note: cleanNote, done: o.status === 'SIAP SAJI' || o.status === 'SELESAI'
          };
        });
      }

      let uiStatus = String(o.status || 'MENUNGGU KONFIRMASI').trim().toUpperCase();
      if (uiStatus === 'MENUNGGU') uiStatus = 'MENUNGGU KONFIRMASI';
      let rawPay = String(o.metodeBayar || 'TUNAI').trim();
      let uiMethod = 'Tunai';
      if (rawPay.toUpperCase() === 'QRIS') uiMethod = 'QRIS';
      else if (rawPay.toUpperCase() === 'TRANSFER') uiMethod = 'Transfer';
      else if (rawPay.toUpperCase() === 'KASBON') uiMethod = 'Kasbon';
      else if (isOpenTabTagged || rawPay.toUpperCase() === 'OPEN TAB') uiMethod = 'Open Tab';

      let payStatus = 'LUNAS';
      if (uiMethod === 'Open Tab') payStatus = 'OPEN TAB';
      if (uiMethod === 'Kasbon') payStatus = 'KASBON';
      if (uiStatus === 'MENUNGGU KONFIRMASI') payStatus = 'BELUM LUNAS';
      if (uiStatus === 'BATAL' || uiStatus === 'KADALUARSA') payStatus = 'BATAL';

      const parsedServerMs = (o.createdAtMs && Number(o.createdAtMs) > 0)
        ? Number(o.createdAtMs)
        : parseOrderTimestampToDateObj(o.timestamp, 0).getTime();

      return {
        orderId: String(o.orderId || '').trim(),
        timestamp: o.timestamp || getCurrentTimestampStr(),
        createdAtMs: parsedServerMs || Date.now(),
        location: o.meja || 'Meja 01',
        customerName: o.nama || 'Pelanggan',
        items: items.length > 0 ? items : [{
          name: o.rincian || 'Menu Pesanan', qty: 1, price: Number(o.total) || 0, note: cleanNote, done: false
        }],
        totalPrice: Number(o.total) || 0,
        paymentMethod: uiMethod,
        selectedAuth: uiMethod,
        paymentStatus: payStatus,
        status: uiStatus,
        settledAtMs: Number(o.settledAtMs) || 0,
        syncStatus: 'synced',
        round: 1,
        source: sourceTag
      };
    }

    function computeOrdersFingerprint(list) {
      if (!Array.isArray(list)) return '0';
      let acc = list.length + '|';
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        const doneCount = Array.isArray(o.items) ? o.items.reduce((s, it) => s + (it.done ? 1 : 0), 0) : 0;
        acc += [o.orderId, o.status, o.paymentStatus, o.paymentMethod, o.settledAtMs || 0, o.isTableCleared ? 1 : 0, o.syncStatus, doneCount].join(':') + ';';
      }
      return acc;
    }

    function computeKasbonFingerprint(list) {
      if (!Array.isArray(list)) return '0';
      return list.length + '|' + list.map(k => [k.order_id, k.total_tagihan, k.status_bayar, k.syncStatus || ''].join(':')).join(';');
    }

    function appendStaffPinQuery(url) {
      const explicitPin = String(typeof currentStaffPin !== 'undefined' ? currentStaffPin : '').trim();
      const crewPin = String((appState && appState.activeCrew && appState.activeCrew.pin) || '').trim();
      const pin = explicitPin || (lastServerRequireGetPin === true ? crewPin : '');
      if (!pin || /[?&](staff_pin|pin)=/i.test(url)) return url;
      return `${url}${url.includes('?') ? '&' : '?'}staff_pin=${encodeURIComponent(pin)}`;
    }

    async function loadArchiveHistoryFromServer(triggerBtn) {
      const targetUrl = (SCRIPT_URL || DEFAULT_SCRIPT_URL).trim();
      if (!targetUrl || targetUrl.includes('TEMPEL_URL')) {
        showToast('URL Google Apps Script belum diatur.', 'pink');
        return;
      }
      if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.dataset.origHtml = triggerBtn.innerHTML;
        triggerBtn.innerHTML = `${uiIcon('refresh', 'ic-sm animate-spin')} <span>Memuat...</span>`;
      }
      try {
        showToast('Memuat arsip lebih dari 35 hari...', 'blue');
        const sep = targetUrl.includes('?') ? '&' : '?';
        const archiveUrl = appendStaffPinQuery(`${targetUrl}${sep}action=GET_ARCHIVE_HISTORY&t=${Date.now()}`);
        const res = await fetch(archiveUrl, {
          redirect: 'follow',
          cache: 'no-cache'
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data.status !== 'success') throw new Error(data.message || 'Gagal memuat arsip');

        let addedOrders = 0;
        if (Array.isArray(data.orders)) {
          const existingMap = new Map((appState.orders || []).map(o => [o.orderId, o]));
          data.orders.forEach(srvO => {
            const oid = String(srvO.orderId || '').trim();
            if (oid && !existingMap.has(oid)) {
              existingMap.set(oid, mapServerOrderToLocal(srvO, 'ARCHIVE'));
              addedOrders++;
            }
          });
          appState.orders = Array.from(existingMap.values());
        }

        let addedExp = 0;
        if (Array.isArray(data.pengeluaran)) {
          const expMap = new Map((appState.pengeluaran || []).map(e => [e.id, e]));
          data.pengeluaran.forEach(srvE => {
            if (srvE.id && !expMap.has(srvE.id)) {
              expMap.set(srvE.id, Object.assign({ source: 'ARCHIVE' }, srvE));
              addedExp++;
            }
          });
          appState.pengeluaran = Array.from(expMap.values());
        }

        if (Array.isArray(data.arsip)) {
          const aMap = new Map((appState.piutangArsip || []).map(a => [a.order_id, a]));
          data.arsip.forEach(a => {
            const oid = String(a.orderId || '').trim();
            if (oid && !aMap.has(oid)) {
              aMap.set(oid, {
                order_id: oid, tanggal: a.tanggal || '-', nama_pelanggan: a.nama || '-',
                rincian_pesanan: a.rincian || '-', total_tagihan: Number(a.total) || 0,
                jatuh_tempo: a.jatuhTempo || '-', status_bayar: a.statusBayar || 'LUNAS',
                tgl_lunas: a.tglLunas || '-', metode_pelunasan: a.metodePelunasan || '-',
                settledAtMs: Number(a.tglLunasMs) || 0
              });
            }
          });
          appState.piutangArsip = Array.from(aMap.values());
        }

        window._archiveHistoryLoaded = true;
        renderTransactionHistory();
        renderExpenseList();
        document.querySelectorAll('.btn-load-archive').forEach(b => {
          b.innerHTML = `${uiIcon('check', 'ic-sm')} <span>Arsip termuat</span>`;
        });
        showToast(`Arsip dimuat: +${addedOrders} pesanan, +${addedExp} pengeluaran.`, 'emerald');
      } catch (err) {
        showToast('Gagal memuat arsip: ' + (err.message || err), 'pink');
        if (triggerBtn && triggerBtn.dataset.origHtml) triggerBtn.innerHTML = triggerBtn.dataset.origHtml;
      } finally {
        if (triggerBtn) triggerBtn.disabled = false;
      }
    }

    async function fetchOrdersFromSheets(showNotification = false, forceFull = false) {
      const targetUrl = (SCRIPT_URL || DEFAULT_SCRIPT_URL).trim();
      if (!targetUrl || targetUrl.includes("TEMPEL_URL")) return;
      if (isFetchingOrders) return;
      isFetchingOrders = true;

      try {
        // Gunakan ?full=1 hanya saat forceFull, menu kosong, atau fetch awal sesi; polling rutin memakai ?fast=1&sinceVer= agar zero-read Sheets saat idle.
        const curDataVer = Number(window._lastDataVersion || 0);
        const hasInitialFull = Boolean(window._hasCompletedInitialFullFetch || window._lastFullFetchMs || curDataVer > 0);
        const needFullMenu = forceFull || !Array.isArray(MENU_CATALOG) || MENU_CATALOG.length === 0 || !hasInitialFull;
        const rawFetchUrl = needFullMenu
          ? (targetUrl.includes('?') ? `${targetUrl}&full=1&t=${Date.now()}` : `${targetUrl}?full=1&t=${Date.now()}`)
          : (targetUrl.includes('?') ? `${targetUrl}&fast=1&sinceVer=${encodeURIComponent(curDataVer)}` : `${targetUrl}?fast=1&sinceVer=${encodeURIComponent(curDataVer)}`);
        const fetchUrl = appendStaffPinQuery(rawFetchUrl);

        const response = await fetch(fetchUrl, {
          redirect: 'follow',
          cache: 'no-cache'
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} (${response.statusText || 'Gagal memuat'})`);
        }
        const result = await response.json();

        if (result.status === "success") {
          if (needFullMenu) {
            window._hasCompletedInitialFullFetch = true;
            window._lastFullFetchMs = Date.now();
          }
          let didDataChange = Boolean(showNotification || forceFull);
          SyncQueue.networkOnline = true;
          if (result.version) lastServerApiVersion = String(result.version);
          if (typeof result.requireGetPin === 'boolean') lastServerRequireGetPin = result.requireGetPin;
          if (result.dataVersion !== undefined && result.dataVersion !== null && !Number.isNaN(Number(result.dataVersion))) {
            window._lastDataVersion = Number(result.dataVersion);
          }
          if (result.unchanged === true && !forceFull) {
            if (typeof SyncQueue.updateSyncBadge === 'function') SyncQueue.updateSyncBadge(false);
            if (showNotification) showToast('Data sudah paling mutakhir.', 'emerald');
            return;
          }

          // Cut-off shift ikut settlement terakhir dari server (konsisten di semua tablet)
          if (Number(result.lastSettlementMs) > 0) {
            const srvCut = Number(result.lastSettlementMs);
            const curCut = Number(localStorage.getItem('CAPTAIN_SHIFT_CUTOFF_MS')) || 0;
            if (srvCut > curCut && typeof ShiftEngine !== 'undefined') ShiftEngine.setShiftCutoffMs(srvCut);
          }

          // 1. Sinkronkan & Simpan Permanen Daftar Menu lengkap jika disertakan (simpan juga item habis agar Kelola Stok bisa mengaktifkan kembali)
          if (Array.isArray(result.menu) && result.menu.length > 0) {
            MENU_CATALOG = result.menu.map(m => Object.assign({}, m, { is_available: m.is_available !== false }));

            // Simpan ke IndexedDB dan LocalStorage untuk offline-first instan
            if (typeof PosIDB !== 'undefined' && PosIDB.db) {
              await PosIDB.putBulk('menu', MENU_CATALOG).catch(console.warn);
            }
            try {
              localStorage.setItem('CAPTAIN_CACHED_MENU', JSON.stringify(MENU_CATALOG));
            } catch (e) {}

            const modalPosEl = document.getElementById('modalPos');
            if (modalPosEl && !modalPosEl.classList.contains('hidden') && (posState.cart.length === 0 || posState.stockManagerMode)) {
              renderPosModalContent();
            }
          }

          // 1b. Sinkronkan daftar menu habis (unavailableMenuIds) dari fast=1 / full=1
          if (Array.isArray(result.unavailableMenuIds)) {
            const nextUnavail = result.unavailableMenuIds.map(id => String(id));
            const prevKey = (appState.unavailableMenuIds || []).join(',');
            const nextKey = nextUnavail.join(',');
            appState.unavailableMenuIds = nextUnavail;
            const unavailSet = new Set(nextUnavail);
            if (Array.isArray(MENU_CATALOG) && MENU_CATALOG.length > 0) {
              MENU_CATALOG.forEach(m => {
                m.is_available = !unavailSet.has(String(m.id));
              });
              if (prevKey !== nextKey) {
                didDataChange = true;
                try { localStorage.setItem('CAPTAIN_CACHED_MENU', JSON.stringify(MENU_CATALOG)); } catch (e) {}
                if (typeof PosIDB !== 'undefined' && PosIDB.db) {
                  PosIDB.putBulk('menu', MENU_CATALOG).catch(console.warn);
                }
                const modalPosEl = document.getElementById('modalPos');
                if (modalPosEl && !modalPosEl.classList.contains('hidden')) {
                  renderPosModalContent();
                }
              }
            }
          }

          // 1c. Sinkronkan Privilege Diskon dari tab Privilege_Diskon
          if (Array.isArray(result.privileges)) {
            appState.privileges = result.privileges;
            try { localStorage.setItem('CAPTAIN_PRIVILEGES', JSON.stringify(result.privileges)); } catch (e) {}
            if (typeof PosIDB !== 'undefined' && PosIDB.db && result.privileges.length > 0) {
              PosIDB.putBulk('privileges', result.privileges).catch(console.warn);
            }
            const modalPosEl = document.getElementById('modalPos');
            if (modalPosEl && !modalPosEl.classList.contains('hidden') && typeof renderPosCart === 'function') {
              renderPosCart();
            }
          }

          // 1d. Sinkronkan Opening Float Default (Modal Awal Laci Shift, default Rp 100.000)
          const srvFloat = result.openingFloatDefault !== undefined
            ? result.openingFloatDefault
            : (result.settings && result.settings.opening_float_default);
          if (srvFloat !== undefined && srvFloat !== null && !Number.isNaN(Number(srvFloat)) && Number(srvFloat) >= 0) {
            const nextFloat = Number(srvFloat);
            if (appState.openingFloatDefault !== nextFloat) {
              appState.openingFloatDefault = nextFloat;
              didDataChange = true;
            }
            try { localStorage.setItem('CAPTAIN_OPENING_FLOAT_DEFAULT', String(nextFloat)); } catch (e) {}
          }

          // 2. Sinkronkan Tab Pesanan_Masuk (window 35h + anti tulis ulang IndexedDB bila identik)
          if (Array.isArray(result.orders)) {
            const serverOrders = result.orders.map(o => mapServerOrderToLocal(o, 'SHEETS'));

            const existingIds = new Set(appState.orders.map(o => o.orderId));
            const newlyArrivedFromWeb = serverOrders.filter(so => !existingIds.has(so.orderId) && so.status === 'MENUNGGU KONFIRMASI');

            appState.clearedTables = appState.clearedTables || {};
            if (result.clearedTables && typeof result.clearedTables === 'object') {
              Object.keys(result.clearedTables).forEach(locKey => {
                const srvMs = Number(result.clearedTables[locKey]) || 0;
                if (srvMs > (Number(appState.clearedTables[locKey]) || 0)) {
                  appState.clearedTables[locKey] = srvMs;
                  didDataChange = true;
                }
              });
            }

            const nowMergeMs = Date.now();
            const localMap = new Map();
            appState.orders.forEach(lo => localMap.set(lo.orderId, lo));

            const orderMap = new Map();
            serverOrders.forEach(so => {
              const prevLocal = localMap.get(so.orderId);
              if (prevLocal) {
                if (prevLocal._overdueAlertFired) so._overdueAlertFired = true;
                so.settledAtMs = Number(so.settledAtMs) || Number(prevLocal.settledAtMs) || 0;
                if (prevLocal.isTableCleared) {
                  so.isTableCleared = true;
                  so.tableClearedAtMs = prevLocal.tableClearedAtMs || Date.now();
                }
                if (so.status === 'MENUNGGU KONFIRMASI' && prevLocal.selectedAuth) {
                  so.selectedAuth = prevLocal.selectedAuth;
                }
              }
              const locClearedMs = Number(appState.clearedTables[so.location]) || 0;
              if (locClearedMs > 0 && so.createdAtMs <= locClearedMs && so.status === 'SELESAI' && so.paymentStatus !== 'OPEN TAB' && so.paymentStatus !== 'BELUM LUNAS') {
                so.isTableCleared = true;
                so.tableClearedAtMs = locClearedMs;
              }
              orderMap.set(so.orderId, so);
            });

            // Pertahankan pending lokal, yang baru dimodifikasi (<10d), serta arsip lama (>35h) yang sudah dimuat manual
            appState.orders.forEach(lo => {
              const recentlyModified = lo.lastModifiedAtMs && (nowMergeMs - lo.lastModifiedAtMs) < 10000;
              if (lo.syncStatus === 'pending' || recentlyModified || (lo.source === 'ARCHIVE' && !orderMap.has(lo.orderId))) {
                orderMap.set(lo.orderId, lo);
              }
            });

            appState.orders = Array.from(orderMap.values());
            const activeOnlyForIdb = appState.orders.filter(o => o.source !== 'ARCHIVE');
            const nextOrdersFp = computeOrdersFingerprint(activeOnlyForIdb);
            if (nextOrdersFp !== window._lastOrdersFingerprint) {
              window._lastOrdersFingerprint = nextOrdersFp;
              didDataChange = true;
              if (typeof PosIDB !== 'undefined' && PosIDB.db) {
                await PosIDB.clear('orders');
                await PosIDB.putBulk('orders', activeOnlyForIdb);
              }
            }

            if (newlyArrivedFromWeb.length > 0) {
              playNotificationSound('newOrder');
              showToast(`${newlyArrivedFromWeb.length} pesanan web baru masuk.`, 'blue');
              if (typeof VoiceAnnouncerEngine !== 'undefined') {
                const firstWeb = newlyArrivedFromWeb[0];
                VoiceAnnouncerEngine.speak(`Pesanan web baru masuk dari ${firstWeb.location || 'Pelanggan'}, atas nama ${firstWeb.customerName || 'Tamu'}.`);
              }
            }
          }

          // 3. Sinkronkan Tab Buku_Piutang (Kasbon Aktif) + Pertahankan kasbon lokal pending
          if (Array.isArray(result.kasbon)) {
            const serverKasbon = result.kasbon.map(k => ({
              order_id: String(k.orderId || '').trim(),
              tanggal: k.tanggal || '-',
              nama_pelanggan: k.nama || '-',
              rincian_pesanan: k.rincian || '-',
              total_tagihan: Number(k.total) || 0,
              jatuh_tempo: k.jatuhTempo || '-',
              status_bayar: k.statusBayar || 'BELUM LUNAS',
              tgl_lunas: k.tglLunas || '-',
              metode_pelunasan: k.metodePelunasan && k.metodePelunasan !== '-' ? k.metodePelunasan : 'QRIS'
            }));
            const settledIds = new Set((appState.piutangArsip || []).map(a => a.order_id));
            const kasbonMap = new Map();
            serverKasbon.forEach(sk => {
              if (!settledIds.has(sk.order_id)) kasbonMap.set(sk.order_id, sk);
            });
            (appState.piutangAktif || []).forEach(lp => {
              if (lp.syncStatus === 'pending' && !settledIds.has(lp.order_id)) {
                kasbonMap.set(lp.order_id, lp);
              }
            });
            appState.piutangAktif = Array.from(kasbonMap.values());
            const nextKasbonFp = computeKasbonFingerprint(appState.piutangAktif);
            if (nextKasbonFp !== window._lastKasbonFingerprint) {
              window._lastKasbonFingerprint = nextKasbonFp;
              didDataChange = true;
              if (typeof PosIDB !== 'undefined' && PosIDB.db) {
                await PosIDB.clear('piutang_aktif');
                await PosIDB.putBulk('piutang_aktif', appState.piutangAktif);
              }
            }
          }

          // 4. Sinkronkan Tab Arsip_Piutang (Riwayat Lunas)
          if (Array.isArray(result.arsip)) {
            const prevArsipMap = new Map((appState.piutangArsip || []).map(a => [a.order_id, a]));
            const arsipMap = new Map();
            result.arsip.forEach(a => {
              const oid = String(a.orderId || '').trim();
              const prev = prevArsipMap.get(oid);
              arsipMap.set(oid, {
                order_id: oid,
                tanggal: a.tanggal || '-',
                nama_pelanggan: a.nama || '-',
                rincian_pesanan: a.rincian || '-',
                total_tagihan: Number(a.total) || 0,
                jatuh_tempo: a.jatuhTempo || '-',
                status_bayar: a.statusBayar || 'LUNAS',
                tgl_lunas: a.tglLunas || '-',
                metode_pelunasan: a.metodePelunasan || '-',
                settledAtMs: Number(a.tglLunasMs) || prev?.settledAtMs || 0
              });
            });
            // Pertahankan arsip yang baru dilunasi secara lokal di shift ini
            (appState.piutangArsip || []).forEach(la => {
              if (!arsipMap.has(la.order_id)) {
                arsipMap.set(la.order_id, la);
              }
            });
            const prevArsipFp = (appState.piutangArsip || []).length + ':' + (appState.piutangArsip || []).reduce((s, a) => s + (Number(a.total_tagihan) || 0), 0);
            appState.piutangArsip = Array.from(arsipMap.values());
            const nextArsipFp = appState.piutangArsip.length + ':' + appState.piutangArsip.reduce((s, a) => s + (Number(a.total_tagihan) || 0), 0);
            if (prevArsipFp !== nextArsipFp) {
              didDataChange = true;
              if (typeof PosIDB !== 'undefined' && PosIDB.db) await PosIDB.putBulk('piutang_arsip', appState.piutangArsip);
            }
          }

          // 5. Sinkronkan Tab Pengumuman / Memo Kedai
          if (Array.isArray(result.pengumuman)) {
            appState.pengumumanList = result.pengumuman;
            try {
              localStorage.setItem('CAPTAIN_CACHED_PENGUMUMAN', JSON.stringify(appState.pengumumanList));
            } catch (e) {}
          }

          // 6. Sinkronkan Tab Pengeluaran (Local-First Merge agar pengeluaran offline tidak tertimpa)
          if (Array.isArray(result.pengeluaran)) {
            const expMap = new Map();
            // Pengeluaran yang sedang menunggu sinkron-hapus jangan dimunculkan lagi oleh data server
            const pendingDelIds = new Set();
            try {
              if (typeof PosIDB !== 'undefined' && PosIDB.db) {
                const ob = await PosIDB.getAll('outbox');
                ob.forEach(i => {
                  if (String(i.action || '').toUpperCase() === 'DELETE_EXPENSE' && i.payload && i.payload.id) pendingDelIds.add(i.payload.id);
                });
              }
            } catch (e) {}
            result.pengeluaran.forEach(se => { if (!pendingDelIds.has(se.id)) expMap.set(se.id, se); });
            (appState.pengeluaran || []).forEach(le => {
              const recentlyCreated = le.createdAtMs && (Date.now() - le.createdAtMs) < 15000;
              if (le.syncStatus === 'pending' || recentlyCreated || (le.source === 'ARCHIVE' && !expMap.has(le.id))) {
                expMap.set(le.id, le);
              }
            });
            const prevExpLen = (appState.pengeluaran || []).length;
            appState.pengeluaran = Array.from(expMap.values());
            if (appState.pengeluaran.length !== prevExpLen || didDataChange) {
              didDataChange = true;
              renderExpenseList();
            }
          }

          // 7. Sinkronkan Tab Kru (Hybrid Crew Switching & RBAC)
          if (Array.isArray(result.kru) && result.kru.length > 0) {
            appState.kruList = result.kru;
            try {
              localStorage.setItem('CAPTAIN_CACHED_KRU', JSON.stringify(appState.kruList));
            } catch (e) {}

            // Perbarui data activeCrew jika ada update nama/peran di sheets
            if (appState.activeCrew) {
              const matched = appState.kruList.find(k => k.id === appState.activeCrew.id);
              if (matched) {
                appState.activeCrew = matched;
                localStorage.setItem('CAPTAIN_ACTIVE_CREW', JSON.stringify(matched));
              }
            } else {
              const defaultCrew = appState.kruList.find(k => k.peran.toLowerCase().includes('kasir')) || appState.kruList[0];
              appState.activeCrew = defaultCrew;
              localStorage.setItem('CAPTAIN_ACTIVE_CREW', JSON.stringify(defaultCrew));
            }
            updateCrewPillUI();
          }

          // 7b. Sinkronkan Pengaturan Meja & Zona dari tab Meja
          if (Array.isArray(result.tables) && result.tables.length > 0) {
            const normalizedTables = result.tables
              .filter(t => t && t.name)
              .map(t => ({
                name: String(t.name).trim(),
                zone: String(t.zone || 'Area Utama').trim(),
                zoneDesc: String(t.zoneDesc || '').trim(),
                type: String(t.type || 'MEJA').trim().toUpperCase()
              }));
            if (normalizedTables.length > 0) {
              if (JSON.stringify(normalizedTables) !== JSON.stringify(TABLE_CONFIG_LIST)) didDataChange = true;
              TABLE_CONFIG_LIST = normalizedTables;
              TABLE_LOCATIONS = normalizedTables.map(t => t.name);
              try {
                localStorage.setItem('CAPTAIN_CACHED_TABLES', JSON.stringify(TABLE_CONFIG_LIST));
              } catch (e) {}
              const posModal = document.getElementById('modalPos');
              if (posModal && !posModal.classList.contains('hidden') && typeof renderPosTableSelector === 'function') {
                renderPosTableSelector();
              }
            }
          }

          // 8. Sinkronkan Riwayat Settlement lintas perangkat dari tab Settlement_Shift
          if (Array.isArray(result.settlements)) {
            try {
              const localList = JSON.parse(localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY') || '[]');
              const settleMap = new Map();
              result.settlements.forEach(s => {
                if (s && s.settlementId) settleMap.set(s.settlementId, s);
              });
              if (Array.isArray(localList)) {
                localList.forEach(ls => {
                  if (!ls || !ls.settlementId) return;
                  if (!settleMap.has(ls.settlementId)) {
                    const tsMs = Date.parse(ls.timestamp || '');
                    const recentlyCreated = !isNaN(tsMs) && (Date.now() - tsMs) < 120000;
                    if (recentlyCreated) settleMap.set(ls.settlementId, ls);
                  }
                });
              }
              const mergedSettlements = Array.from(settleMap.values())
                .sort((a, b) => (Date.parse(b.timestamp || '') || 0) - (Date.parse(a.timestamp || '') || 0))
                .slice(0, 50);
              localStorage.setItem('CAPTAIN_SETTLEMENT_HISTORY', JSON.stringify(mergedSettlements));
              const modalEl = document.getElementById('modalSettlement');
              if (modalEl && !modalEl.classList.contains('hidden') && typeof renderSettlementHistory === 'function') {
                renderSettlementHistory();
              }
            } catch (e) {}
          }

          if (didDataChange) {
            saveState();
            renderAll();
          }
          SyncQueue.updateSyncBadge();

          if (showNotification) {
            showToast(`Sinkronisasi berhasil (${result.orders?.length || 0} pesanan, ${MENU_CATALOG.length} menu).`, 'emerald');
          }
        } else if (result.status === 'unauthorized') {
          lastServerRequireGetPin = true;
          if (showNotification) {
            showToast(result.message || 'PIN staf valid diperlukan untuk sinkronisasi.', 'pink');
          }
          if (!window._pinAuthPromptedOnce && typeof KioskDialogEngine !== 'undefined' && typeof KioskDialogEngine.promptPin === 'function') {
            window._pinAuthPromptedOnce = true;
            setTimeout(async () => {
              try {
                const auth = await KioskDialogEngine.promptPin({
                  title: 'Otorisasi Sinkronisasi Server',
                  subtitle: 'Keamanan API (require_get_pin) aktif. Masukkan PIN Kru untuk sinkronisasi:',
                  minDigits: 4,
                  maxDigits: 8,
                  confirmText: 'Simpan & Sinkronkan'
                });
                if (auth && auth.pin && auth.pin.trim()) {
                  currentStaffPin = auth.pin.trim();
                  try {
                    localStorage.setItem('CAPTAIN_STAFF_PIN', currentStaffPin);
                    sessionStorage.setItem('CAPTAIN_STAFF_PIN', currentStaffPin);
                  } catch (_) {}
                  if (typeof updateStaffPinStatusDisplay === 'function') updateStaffPinStatusDisplay();
                  window._pinAuthPromptedOnce = false;
                  if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.rescueWithNewPin === 'function') {
                    SyncQueue.rescueWithNewPin();
                  }
                  fetchOrdersFromSheets(true, true);
                } else {
                  window._pinAuthPromptedOnce = false;
                }
              } catch (_) { window._pinAuthPromptedOnce = false; }
            }, 0);
          } else if (showNotification) {
            window._pinAuthPromptedOnce = false;
          }
        }
      } catch (error) {
        console.warn("Gagal terhubung ke Google Sheets:", error);
        SyncQueue.networkOnline = navigator.onLine;
        SyncQueue.updateSyncBadge();
        if (showNotification) {
          const detail = (error && error.message) ? error.message : String(error);
          showToast(`Gagal menarik data: ${detail}`, 'pink');
        }
      } finally {
        isFetchingOrders = false;
      }
    }

    // Direct fetch executor untuk SyncQueue
    async function sendActionToSheetsDirect(payload, opts = {}) {
      if (!SCRIPT_URL || SCRIPT_URL.includes("TEMPEL_URL")) return null;
      const timeoutMs = Number(opts.timeoutMs) || 15000;
      const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timerId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

      try {
        const requestPayload = { ...payload };
        requestPayload.requestId = payload.requestId || (crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(16).slice(2)}`);

        const response = await fetch(SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(requestPayload),
          signal: controller ? controller.signal : undefined
        });
        if (!response.ok) {
          const transient = response.status === 429 || response.status >= 500;
          return { status: 'error', transient, message: `HTTP ${response.status} dari Google Apps Script` };
        }
        const resData = await response.json().catch(() => null);
        if (!resData) {
          return { status: 'error', transient: true, message: 'Respons server bukan JSON valid (cek izin deployment GAS)' };
        }
        return resData;
      } catch (netErr) {
        if (netErr && netErr.name === 'AbortError') {
          return { status: 'network_error', transient: true, message: `Timeout koneksi (${Math.round(timeoutMs / 1000)}d)` };
        }
        console.warn('POST ke server gagal, dijadwalkan ulang:', netErr);
        return null;
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    }

    // P6 & FASE 2: Kirim aksi via Outbox Sync Queue (Local-First: Eksekusi lokal instan & antrean otomatis)
    async function sendActionToSheets(payload) {
      if (!payload || !payload.action) return null;

      // Hybrid RBAC: Otomatis sertakan kredensial Kru aktif tanpa prompt berulang
      const activeStaff = appState.activeCrew || { nama: 'Kasir', pin: '1234', peran: 'Kasir' };
      payload.staff = payload.staff || activeStaff.nama;
      payload.staff_pin = payload.staff_pin || activeStaff.pin || currentStaffPin;
      payload.actor = payload.actor || activeStaff.nama;

      const orderId = payload.orderId || payload.order_id || payload.parentOrderId || '';
      await SyncQueue.enqueue(payload.action, payload, orderId);
      return { status: 'queued', orderId };
    }

    // Manajemen Sesi Shift & PIN Staf Bebas Delay
    async function promptChangeStaffPin() {
      const res = await KioskDialogEngine.promptPin({
        title: 'Ubah PIN Staf Shift',
        subtitle: 'Masukkan PIN Staf baru untuk sesi aktif saat ini (minimal 4 digit).',
        defaultPin: currentStaffPin || '',
        minDigits: 4,
        maxDigits: 8,
        confirmText: 'Simpan PIN'
      });
      if (res && res.pin && res.pin.trim()) {
        currentStaffPin = res.pin.trim();
        localStorage.setItem('CAPTAIN_STAFF_PIN', currentStaffPin);
        sessionStorage.setItem('CAPTAIN_STAFF_PIN', currentStaffPin);
        window._pinAuthPromptedOnce = false;
        showToast('PIN staf shift berhasil diperbarui!', 'cyan');
        updateStaffPinStatusDisplay();
        fetchOrdersFromSheets(true, true);
      }
    }

    function logoutStaffPin() {
      currentStaffPin = '';
      localStorage.removeItem('CAPTAIN_STAFF_PIN');
      sessionStorage.removeItem('CAPTAIN_STAFF_PIN');
      showToast('Sesi staf keluar. PIN dihapus dari perangkat.', 'pink');
      updateStaffPinStatusDisplay();
    }

    // =========================================================================
    // CREW SWITCHER & ROLE-BASED ACCESS CONTROL (RBAC) LOGIC
    // =========================================================================
    let crewSwitchTarget = null;
    let crewSwitchEnteredPin = '';

    window.openCrewSwitchModal = openCrewSwitchModal;
    window.selectCrewForSwitch = selectCrewForSwitch;
    window.handleCrewPinDigit = handleCrewPinDigit;
    window.updateCrewPillUI = updateCrewPillUI;

    function updateCrewPillUI() {
      const pill = document.getElementById('headerCrewPill');
      const dot = document.getElementById('crewRoleDot');
      const text = document.getElementById('crewPillText');
      const crew = appState.activeCrew || { nama: 'Kasir', peran: 'Kasir', pin: '1234' };
      const roleLower = String(crew.peran || '').toLowerCase();

      const roleBadgeEl = document.getElementById('settingsCurrentRoleBadge');
      if (roleBadgeEl) roleBadgeEl.textContent = `${crew.nama} (${crew.peran || 'Kasir'})`;

      if (!pill || !dot || !text) return;
      text.textContent = crew.nama || 'Kasir';
      pill.title = `${crew.nama} (${crew.peran || 'Kasir'}) — klik untuk ganti kru`;

      if (roleLower.includes('supervisor') || roleLower.includes('owner')) {
        dot.className = 'w-2 h-2 rounded-full bg-blue-600 shrink-0';
        pill.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 transition';
      } else if (roleLower.includes('barista')) {
        dot.className = 'w-2 h-2 rounded-full bg-amber-500 shrink-0';
        pill.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 transition';
      } else {
        dot.className = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
        pill.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 transition';
      }
    }

    function openCrewSwitchModal() {
      crewSwitchTarget = null;
      crewSwitchEnteredPin = '';
      const keypadContainer = document.getElementById('crewPinKeypadContainer');
      if (keypadContainer) keypadContainer.classList.add('hidden');
      renderCrewSwitchList();
      openModal('modalCrewSwitch');
    }

    function renderCrewSwitchList() {
      const container = document.getElementById('crewSwitchList');
      if (!container) return;

      const list = (appState.kruList && appState.kruList.length > 0) ? appState.kruList : DEFAULT_KRU_LIST;
      const activeId = appState.activeCrew ? appState.activeCrew.id : '';

      container.innerHTML = list.map(k => {
        const isActive = k.id === activeId;
        const roleLower = String(k.peran || '').toLowerCase();
        let roleBadge = 'bg-slate-100 text-slate-700 border-slate-200';
        let roleIcon = uiIcon('user');
        if (roleLower.includes('supervisor') || roleLower.includes('owner')) {
          roleBadge = 'bg-blue-50 text-blue-700 border-blue-200';
          roleIcon = uiIcon('shield');
        } else if (roleLower.includes('barista')) {
          roleBadge = 'bg-amber-50 text-amber-800 border-amber-200';
          roleIcon = uiIcon('coffee');
        }

        return `
          <div onclick="selectCrewForSwitch('${k.id}')" class="p-3 rounded-[14px] border transition cursor-pointer flex items-center justify-between ${isActive ? 'bg-blue-50/70 border-blue-400' : 'bg-white hover:bg-slate-50 border-slate-200'}">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-[10px] flex items-center justify-center text-slate-600 bg-slate-100">
                ${roleIcon}
              </div>
              <div>
                <div class="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                  ${escapeHtml(k.nama)}
                  ${isActive ? '<span class="text-xs font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Aktif</span>' : ''}
                </div>
                <div class="flex items-center gap-2 mt-0.5">
                  <span class="text-xs px-2 py-0.5 rounded-full border ${roleBadge}">${escapeHtml(k.peran)}</span>
                </div>
              </div>
            </div>
            <span class="text-xs font-medium text-blue-600 ${isActive ? 'hidden' : ''}">Pilih</span>
          </div>
        `;
      }).join('');
    }

    function selectCrewForSwitch(crewId) {
      const list = (appState.kruList && appState.kruList.length > 0) ? appState.kruList : DEFAULT_KRU_LIST;
      const target = list.find(k => k.id === crewId);
      if (!target) return;

      if (appState.activeCrew && appState.activeCrew.id === target.id) {
        showToast(`${target.nama} sudah aktif.`, 'cyan');
        closeModal('modalCrewSwitch');
        return;
      }

      crewSwitchTarget = target;
      crewSwitchEnteredPin = '';

      const nameEl = document.getElementById('pinTargetCrewName');
      if (nameEl) nameEl.textContent = `${target.nama} (${target.peran})`;

      const errEl = document.getElementById('pinErrorMessage');
      if (errEl) errEl.classList.add('hidden');

      updatePinDotsUI();

      const keypadContainer = document.getElementById('crewPinKeypadContainer');
      if (keypadContainer) {
        keypadContainer.classList.remove('hidden');
        keypadContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }

    function handleCrewPinDigit(key) {
      if (!crewSwitchTarget) return;

      const errEl = document.getElementById('pinErrorMessage');
      if (errEl) errEl.classList.add('hidden');

      if (key === 'C') {
        crewSwitchEnteredPin = '';
      } else if (key === 'DEL') {
        crewSwitchEnteredPin = crewSwitchEnteredPin.slice(0, -1);
      } else if (/^\d$/.test(key)) {
        if (crewSwitchEnteredPin.length < 4) {
          crewSwitchEnteredPin += key;
        }
      }

      updatePinDotsUI();

      if (crewSwitchEnteredPin.length === 4) {
        setTimeout(verifyAndApplyCrewSwitch, 150);
      }
    }

    function updatePinDotsUI() {
      const container = document.getElementById('pinDotsDisplay');
      if (!container) return;
      const dots = container.querySelectorAll('span');
      dots.forEach((d, idx) => {
        if (idx < crewSwitchEnteredPin.length) {
          d.className = 'w-3.5 h-3.5 rounded-full border border-blue-600 bg-blue-600 scale-110 transition-all';
        } else {
          d.className = 'w-3.5 h-3.5 rounded-full border border-slate-300 bg-white transition-all';
        }
      });
    }

    function verifyAndApplyCrewSwitch() {
      if (!crewSwitchTarget) return;

      const expectedPin = String(crewSwitchTarget.pin || '').trim();
      if (crewSwitchEnteredPin === expectedPin) {
        // PIN Benar! Terapkan switch kru
        appState.activeCrew = crewSwitchTarget;
        currentStaffPin = expectedPin;
        localStorage.setItem('CAPTAIN_ACTIVE_CREW', JSON.stringify(crewSwitchTarget));
        localStorage.setItem('CAPTAIN_STAFF_PIN', expectedPin);
        sessionStorage.setItem('CAPTAIN_STAFF_PIN', expectedPin);

        saveState();
        updateCrewPillUI();
        updateStaffPinStatusDisplay();
        if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.rescueWithNewPin === 'function') {
          SyncQueue.rescueWithNewPin();
        }
        const roleBadgeEl = document.getElementById('settingsCurrentRoleBadge');
        if (roleBadgeEl) roleBadgeEl.textContent = `${crewSwitchTarget.nama} (${crewSwitchTarget.peran})`;

        // Otomatis pre-fill nama petugas di form pengeluaran jika ada
        const expStaffInput = document.getElementById('inputExpenseStaff');
        if (expStaffInput) expStaffInput.value = crewSwitchTarget.nama;

        closeModal('modalCrewSwitch');
        showToast(`Selamat bertugas, ${crewSwitchTarget.nama} (${crewSwitchTarget.peran}).`, 'emerald');

        // Jika peran Barista dan saat ini sedang di tampilan Kasir, tawarkan pindah ke KDS
        if (String(crewSwitchTarget.peran).toLowerCase().includes('barista') && currentRole !== 'barista') {
          const crewName = crewSwitchTarget.nama;
          setTimeout(async () => {
            const goKds = await KioskDialogEngine.confirm({
              title: 'Buka Tampilan Barista KDS?',
              message: `Ingin langsung membuka tampilan Barista KDS untuk ${crewName}?`,
              confirmText: 'Buka Barista KDS',
              cancelText: 'Tetap di Kasir',
              tone: 'info'
            });
            if (goKds) {
              switchRole('barista');
            }
          }, 250);
        } else if (String(crewSwitchTarget.peran).toLowerCase().includes('kasir') && currentRole !== 'kasir') {
          switchRole('kasir');
        }
      } else {
        // PIN Salah
        const errEl = document.getElementById('pinErrorMessage');
        if (errEl) errEl.classList.remove('hidden');
        crewSwitchEnteredPin = '';
        updatePinDotsUI();
        playNotificationSound('error');
      }
    }

    function updateStaffPinStatusDisplay() {
      const el = document.getElementById('settingsStaffPinStatus');
      if (!el) return;
      const crew = (typeof getActiveStaffInfo === 'function')
        ? getActiveStaffInfo()
        : (appState.activeCrew || null);
      const crewLabel = crew && crew.nama ? `${crew.nama} (${crew.peran || 'Kasir'})` : 'Belum login';
      el.textContent = currentStaffPin
        ? `${crewLabel} · PIN aktif (${'*'.repeat(currentStaffPin.length)})`
        : `${crewLabel} · PIN belum diatur`;
    }

    // Modal Viewer untuk Antrean Sinkronisasi Lokal
    async function openSyncQueueModal() {
      const netStatus = document.getElementById('queueNetworkStatus');
      const countEl = document.getElementById('queuePendingCount');
      const listEl = document.getElementById('queueListContainer');

      const isOnline = SyncQueue.networkOnline;
      netStatus.className = isOnline
        ? 'font-mono font-semibold text-sm text-emerald-700 flex items-center gap-1.5'
        : 'font-mono font-semibold text-sm text-rose-600 flex items-center gap-1.5';
      netStatus.innerHTML = isOnline
        ? '<span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Online'
        : '<span class="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Offline';

      const engineEl = document.getElementById('queueStorageEngine');
      if (engineEl) {
        const urlTail = String(SCRIPT_URL || '').slice(-10) || '-';
        const batchState = SyncQueue._batchUnsupported ? 'Single' : 'Batch';
        const verLabel = APP_BUILD_CHANNEL === 'canary' ? `${CLIENT_APP_VERSION}-Canary` : CLIENT_APP_VERSION;
        engineEl.textContent = `${verLabel} (${batchState}) · GAS v${lastServerApiVersion} · ...${urlTail}`;
      }

      if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.recoverPendingFromAppState === 'function') {
        await SyncQueue.recoverPendingFromAppState();
      }
      const pending = await SyncQueue.getPendingItems();
      countEl.textContent = `${pending.length} transaksi`;

      if (pending.length === 0) {
        listEl.innerHTML = `<div class="py-6 text-center text-slate-400 text-xs">Antrean kosong. Semua transaksi tersinkron.</div>`;
      } else {
        listEl.innerHTML = pending.map((item) => `
          <div class="py-2.5 px-3 rounded-[10px] border border-slate-200 bg-white flex items-center justify-between gap-3 mb-1.5">
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="font-mono font-semibold text-slate-900 text-xs">#${escapeHtml(item.orderId || '-')}</span>
                <span class="px-1.5 py-0.5 rounded font-mono text-xs bg-slate-100 text-slate-700">${escapeHtml(item.action)}</span>
              </div>
              <div class="text-xs text-slate-500 font-mono mt-0.5 truncate">
                Percobaan: ${item.attempts || 0} · ${item.lastError ? `<span class="text-rose-600 font-medium">${escapeHtml(item.lastError)}</span>` : 'Menunggu sinkronisasi'}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <span class="px-2 py-0.5 rounded-full text-xs font-mono font-medium ${item.status === 'failed' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}">
                ${item.permanent ? 'Ditolak' : item.status}
              </span>
              <button type="button" onclick="SyncQueue.discardItem(${item.id})" title="Hapus dari antrean" class="p-1.5 rounded-[10px] hover:bg-rose-50 text-rose-600 transition">${uiIcon('trash', 'ic-sm')}</button>
            </div>
          </div>
        `).join('');
      }

      openModal('modalSyncQueue');
    }

    async function forceSyncNow() {
      SyncQueue.networkOnline = navigator.onLine;
      if (!SyncQueue.networkOnline) {
        showToast('Tablet sedang offline. Periksa koneksi Wi-Fi/data.', 'pink');
        await openSyncQueueModal();
        return;
      }
      const btn = document.getElementById('btnForceSyncNow');
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = `${uiIcon('refresh', 'ic-sm animate-spin')} <span>Menyinkronkan...</span>`;
      }
      try {
        showToast('Menyinkronkan antrean ke Google Sheets...', 'blue');
        await SyncQueue.flush({ force: true });
        await fetchOrdersFromSheets(false, false);
        const remaining = await SyncQueue.getPendingItems();
        await openSyncQueueModal();
        if (remaining.length === 0) {
          showToast('Semua antrean berhasil tersinkron.', 'emerald');
        } else {
          const firstErr = remaining.find(r => r.lastError)?.lastError || 'Masih menunggu giliran';
          showToast(`Tersisa ${remaining.length} antrean: ${firstErr}`, 'amber');
        }
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = `${uiIcon('refresh', 'ic-sm')} <span>Sinkronkan</span>`;
        }
      }
    }

    function updateSyncBadgeUI(isConnected = true) {
      SyncQueue.networkOnline = isConnected;
      SyncQueue.updateSyncBadge();
    }
