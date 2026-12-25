    /*************************************************************************
     * M. RENDER ENGINE (KASIR, BARISTA KDS, DAN BUKU PIUTANG)
     *************************************************************************/
    function renderAll() {
      updateHeaderMetrics();
      if (currentRole === 'barista') {
        renderBaristaKds();
      } else if (currentRole === 'radar') {
        if (typeof renderRadarFloorMap === 'function') renderRadarFloorMap();
        const dm = document.getElementById('modalTableDetail');
        if (dm && !dm.classList.contains('hidden') && typeof currentTableDetailLoc !== 'undefined' && currentTableDetailLoc && typeof renderTableDetail === 'function') {
          renderTableDetail();
        }
      } else {
        renderCashierKanban();
      }
      const modalPiutangEl = document.getElementById('modalPiutang');
      if (modalPiutangEl && !modalPiutangEl.classList.contains('hidden')) {
        renderPiutangTables();
      }
      const modalHistoryEl = document.getElementById('modalHistory');
      if (modalHistoryEl && !modalHistoryEl.classList.contains('hidden')) {
        renderTransactionHistory();
      }
    }

    // P11: Arahkan 'Lihat detail' Kartu Belum Lunas secara kontekstual (Open Tab -> sorot kolom; Kasbon -> buka Buku Kasbon)
    let _openTabHighlightTimer = null;
    function scrollToOpenTabSection() {
      const hasOpenTab = Array.isArray(appState.orders) && appState.orders.some(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL' && o.status !== 'KADALUARSA');
      const hasKasbon = Array.isArray(appState.piutangAktif) && appState.piutangAktif.length > 0;

      if (hasOpenTab) {
        if (currentRole !== 'kasir' && typeof switchRole === 'function') {
          switchRole('kasir');
        }
        const openTabCol = document.getElementById('kanbanColOpenTab');
        if (openTabCol) {
          if (typeof setKanbanTabletView === 'function' && window.innerWidth < 1280) {
            setKanbanTabletView('col4');
          }
          openTabCol.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          openTabCol.classList.add('ring-2', 'ring-blue-500');
          if (_openTabHighlightTimer) clearTimeout(_openTabHighlightTimer);
          _openTabHighlightTimer = setTimeout(() => {
            openTabCol.classList.remove('ring-2', 'ring-blue-500');
            _openTabHighlightTimer = null;
          }, 1600);
        } else {
          const viewKasir = document.getElementById('viewKasir');
          if (viewKasir) viewKasir.scrollIntoView({ behavior: 'smooth' });
        }
        return;
      }

      if (hasKasbon && typeof openModal === 'function') {
        openModal('modalPiutang');
        return;
      }

      if (typeof showToast === 'function') {
        showToast('Semua tagihan sudah lunas', 'emerald');
      }
    }

    let currentAnnouncementIdx = 0;
    let lastAnnouncementRotationMs = Date.now();

    function isAnnouncementActiveAtCurrentTime(waktu) {
      if (!waktu || typeof waktu !== 'string') return true;
      const w = waktu.trim().toLowerCase();
      if (w === '' || w === '-' || w.includes('semua') || w.includes('kosong') || w.includes('all') || w.includes('kapan saja')) return true;

      const now = new Date();
      const hour = now.getHours();
      const minute = now.getMinutes();
      const currentTotalMin = hour * 60 + minute;

      // Cek kata kunci shift
      if (w.includes('pagi') && (hour >= 5 && hour < 11)) return true;
      if (w.includes('siang') && (hour >= 11 && hour < 15)) return true;
      if (w.includes('sore') && (hour >= 15 && hour < 19)) return true;
      if (w.includes('malam') && (hour >= 19 || hour < 5)) return true;

      // Cek format jam: misal "07:00-11:00" atau "07.00 - 11.00" atau "12-14"
      const rangeMatch = w.match(/(\d{1,2})[:.]?(\d{2})?\s*-\s*(\d{1,2})[:.]?(\d{2})?/);
      if (rangeMatch) {
        const startHour = parseInt(rangeMatch[1], 10);
        const startMin = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : 0;
        const endHour = parseInt(rangeMatch[3], 10);
        const endMin = rangeMatch[4] ? parseInt(rangeMatch[4], 10) : 0;

        const startTotal = startHour * 60 + startMin;
        const endTotal = endHour * 60 + endMin;

        if (startTotal <= endTotal) {
          return currentTotalMin >= startTotal && currentTotalMin <= endTotal;
        } else {
          return currentTotalMin >= startTotal || currentTotalMin <= endTotal;
        }
      }

      return false;
    }

    function cycleNextAnnouncement() {
      currentAnnouncementIdx++;
      lastAnnouncementRotationMs = Date.now();
      updateModernDashboard();
    }

    /*************************************************************************
     * SHIFT SESSION & CUT-OFF ENGINE (ISOLASI & RESET METRIK PER SHIFT)
     *************************************************************************/
    const ShiftEngine = {
      getShiftCutoffMs() {
        const stored = localStorage.getItem('CAPTAIN_SHIFT_CUTOFF_MS');
        // Hari operasional kedai: pergantian hari di pukul 05:00 pagi agar shift yang tutup lewat tengah malam (00:00–04:59) tidak ter-reset paksa
        const now = new Date();
        const opDayStart = new Date(now);
        if (now.getHours() < 5) {
          opDayStart.setDate(opDayStart.getDate() - 1);
        }
        opDayStart.setHours(5, 0, 0, 0);

        if (stored && Number(stored) > 0) {
          const cutMs = Number(stored);
          if (cutMs < opDayStart.getTime()) {
            this.setShiftCutoffMs(opDayStart.getTime());
            return opDayStart.getTime();
          }
          return cutMs;
        }
        this.setShiftCutoffMs(opDayStart.getTime());
        return opDayStart.getTime();
      },

      setShiftCutoffMs(ms) {
        localStorage.setItem('CAPTAIN_SHIFT_CUTOFF_MS', String(ms));
      },

      getOpeningFloat() {
        const curCut = this.getShiftCutoffMs();
        try {
          const rawOvr = localStorage.getItem('CAPTAIN_SHIFT_FLOAT_OVERRIDE');
          if (rawOvr) {
            const ovr = JSON.parse(rawOvr);
            if (ovr && Number(ovr.cutoff) === Number(curCut) && Number.isFinite(Number(ovr.amount))) {
              return Math.max(0, Number(ovr.amount));
            }
          }
        } catch (e) {}
        if (typeof appState !== 'undefined' && appState && appState.openingFloatDefault !== undefined && !isNaN(Number(appState.openingFloatDefault))) {
          return Math.max(0, Number(appState.openingFloatDefault));
        }
        try {
          const cached = localStorage.getItem('CAPTAIN_OPENING_FLOAT_DEFAULT');
          if (cached !== null && cached !== '' && !isNaN(Number(cached))) {
            return Math.max(0, Number(cached));
          }
        } catch (e) {}
        return 100000;
      },

      setOpeningFloatOverride(amount) {
        const curCut = this.getShiftCutoffMs();
        const val = Math.max(0, Number(amount) || 0);
        try {
          localStorage.setItem('CAPTAIN_SHIFT_FLOAT_OVERRIDE', JSON.stringify({ cutoff: curCut, amount: val }));
        } catch (e) {}
        return val;
      },

      clearOpeningFloatOverride() {
        try { localStorage.removeItem('CAPTAIN_SHIFT_FLOAT_OVERRIDE'); } catch (e) {}
      },

      isRecordInCurrentShift(record) {
        const cutoff = this.getShiftCutoffMs();
        if (record.settledAtMs && Number(record.settledAtMs) >= cutoff) {
          return true;
        }
        let recMs = 0;
        if (record.createdAtMs && Number(record.createdAtMs) > 0) {
          recMs = Number(record.createdAtMs);
        } else if (record.timestamp) {
          recMs = parseOrderTimestampToDateObj(record.timestamp, 0).getTime();
        }
        return recMs >= cutoff;
      },

      getCurrentShiftMetrics() {
        const cutoff = this.getShiftCutoffMs();

        // Identifikasi nota yang pernah dicicil via Arsip Piutang (ID berakhiran -C...) agar tidak dihitung dobel dengan total awal order
        const installmentParentIds = new Set();
        (appState.piutangArsip || []).forEach(arch => {
          const m = String(arch.order_id || '').match(/^(.+)-C[A-Z0-9]+$/);
          if (m) installmentParentIds.add(m[1]);
        });

        // 1. Pesanan lunas dalam shift aktif saat ini (termasuk Open Tab / Kasbon non-cicilan yang dilunasi pada shift ini)
        const shiftOrders = appState.orders.filter(o => o.status !== 'BATAL' && o.status !== 'KADALUARSA' && this.isRecordInCurrentShift(o));
        const shiftOrdersLunas = shiftOrders.filter(o => o.paymentStatus === 'LUNAS');
        const nonInstallmentLunas = shiftOrdersLunas.filter(o => !installmentParentIds.has(o.orderId));
        const countedOrderIds = new Set(nonInstallmentLunas.map(o => o.orderId));

        let cashSales = nonInstallmentLunas
          .filter(o => String(o.paymentMethod || '').trim().toLowerCase() === 'tunai')
          .reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);

        let qrisSales = nonInstallmentLunas
          .filter(o => String(o.paymentMethod || '').trim().toLowerCase() !== 'tunai') // Mencakup QRIS & Transfer
          .reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);

        // 1b. Tambahkan seluruh pelunasan & cicilan kasbon di piutangArsip yang terjadi pada shift ini
        (appState.piutangArsip || []).forEach(arch => {
          if (!arch || countedOrderIds.has(arch.order_id)) return;
          const settledMs = arch.settledAtMs
            ? Number(arch.settledAtMs)
            : (arch.tgl_lunas && arch.tgl_lunas !== '-' ? parseOrderTimestampToDateObj(arch.tgl_lunas, 0).getTime() : 0);
          if (settledMs >= cutoff) {
            const amt = Number(arch.total_tagihan) || 0;
            if (String(arch.metode_pelunasan || '').trim().toLowerCase() === 'tunai') {
              cashSales += amt;
            } else {
              qrisSales += amt;
            }
          }
        });

        const totalRevenue = cashSales + qrisSales;

        // 2. Pengeluaran dalam shift aktif (Cash dari laci vs Non-Tunai/QRIS/Transfer)
        const shiftExpenses = (appState.pengeluaran || []).filter(e => {
          let eMs = e.createdAtMs ? Number(e.createdAtMs) : (e.timestamp ? parseOrderTimestampToDateObj(e.timestamp, 0).getTime() : 0);
          return eMs >= cutoff;
        });

        const cashExpense = shiftExpenses
          .filter(e => isExpenseCashDrawer(e.sumberDana))
          .reduce((s, e) => s + (Number(e.nominal) || 0), 0);

        const qrisExpense = shiftExpenses
          .filter(e => !isExpenseCashDrawer(e.sumberDana))
          .reduce((s, e) => s + (Number(e.nominal) || 0), 0);

        const totalExpense = cashExpense + qrisExpense;

        // 3. Kasbon / Open Tab yang masih belum lunas dalam shift aktif
        const shiftKasbon = shiftOrders
          .filter(o => o.paymentStatus === 'OPEN TAB' || o.paymentStatus === 'KASBON')
          .reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);

        // 4. Target uang fisik laci shift aktif: Modal Awal Laci + Cash Masuk - Cash Keluar (izinkan nilai minus jika terjadi talangan)
        const openingFloat = this.getOpeningFloat();
        const targetCash = openingFloat + cashSales - cashExpense;

        return {
          cutoff,
          openingFloat,
          shiftOrders,
          shiftOrdersLunas,
          totalRevenue,
          cashSales,
          qrisSales,
          cashExpense,
          qrisExpense,
          totalExpense,
          shiftKasbon,
          targetCash
        };
      },

      breakdown(fromMs, toMs = Infinity, explicitFloat = undefined) {
        const cut = Number(fromMs) || 0;
        const end = Number.isFinite(toMs) ? Number(toMs) : Infinity;
        const openingFloat = (explicitFloat !== undefined && explicitFloat !== null)
          ? Math.max(0, Number(explicitFloat) || 0)
          : this.getOpeningFloat();
        const normGrp = (m) => {
          const s = String(m || 'Tunai').trim().toUpperCase();
          if (s === 'QRIS') return 'QRIS';
          if (s === 'TRANSFER') return 'Transfer';
          return 'Tunai';
        };
        const fmtHm = (ms, fallbackStr) => {
          if (ms && Number(ms) > 0) {
            const d = new Date(Number(ms));
            return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          }
          const m = String(fallbackStr || '').match(/(\d{2}:\d{2})/);
          return m ? m[1] : '-';
        };
        let cashSales = 0, qrisOnly = 0, transferOnly = 0, shiftKasbon = 0;
        const sales = [], expenses = [], kasbon = [];

        const arsipInRange = (appState.piutangArsip || []).filter(a => {
          if (!a) return false;
          const t = Number(a.settledAtMs) || (a.tgl_lunas && a.tgl_lunas !== '-' ? parseOrderTimestampToDateObj(a.tgl_lunas, 0).getTime() : 0);
          return t >= cut && t <= end;
        });
        const arsipBaseIds = new Set();
        arsipInRange.forEach(a => {
          const id = String(a.order_id || '');
          arsipBaseIds.add(id.replace(/-C[A-Z0-9]+$/i, ''));
          const amt = Number(a.total_tagihan) || 0;
          const grp = normGrp(a.metode_pelunasan);
          if (grp === 'QRIS') qrisOnly += amt;
          else if (grp === 'Transfer') transferOnly += amt;
          else cashSales += amt;
          const t = Number(a.settledAtMs) || (a.tgl_lunas && a.tgl_lunas !== '-' ? parseOrderTimestampToDateObj(a.tgl_lunas, 0).getTime() : 0);
          sales.push({
            ms: t, t: fmtHm(t, a.tgl_lunas), id: id.slice(-10),
            loc: 'Pelunasan', nm: String(a.nama_pelanggan || 'Tamu'),
            m: grp, a: amt, k: 1
          });
        });

        (appState.orders || []).forEach(o => {
          if (!o || o.status === 'BATAL' || o.status === 'KADALUARSA') return;
          const crtMs = (o.createdAtMs && Number(o.createdAtMs) > 0) ? Number(o.createdAtMs) : (o.timestamp ? parseOrderTimestampToDateObj(o.timestamp, 0).getTime() : 0);
          if (o.paymentStatus === 'KASBON') {
            if (crtMs >= cut && crtMs <= end) {
              const amt = Number(o.totalPrice) || 0;
              shiftKasbon += amt;
              kasbon.push({
                ms: crtMs, t: fmtHm(crtMs, o.timestamp), id: String(o.orderId || '').slice(-10),
                loc: String(o.location || '-'), nm: String(o.customerName || 'Tamu'), a: amt
              });
            }
            return;
          }
          if (o.paymentStatus !== 'LUNAS') return;
          if (arsipBaseIds.has(o.orderId)) return;
          const effMs = Math.max(Number(o.settledAtMs) || 0, crtMs);
          if (effMs < cut || effMs > end) return;
          const amt = Number(o.totalPrice) || 0;
          const grp = normGrp(o.paymentMethod);
          if (grp === 'QRIS') qrisOnly += amt;
          else if (grp === 'Transfer') transferOnly += amt;
          else cashSales += amt;
          sales.push({
            ms: effMs, t: fmtHm(effMs, o.timestamp), id: String(o.orderId || '').slice(-10),
            loc: String(o.location || '-'), nm: String(o.customerName || 'Tamu'),
            m: grp, a: amt, k: 0
          });
        });

        let cashExpense = 0, qrisExpense = 0;
        (appState.pengeluaran || []).forEach(e => {
          const t = e.createdAtMs ? Number(e.createdAtMs) : (e.timestamp ? parseOrderTimestampToDateObj(e.timestamp, 0).getTime() : 0);
          if (t >= cut && t <= end) {
            const amt = Number(e.nominal) || 0;
            const drw = isExpenseCashDrawer(e.sumberDana) ? 1 : 0;
            if (drw) cashExpense += amt; else qrisExpense += amt;
            expenses.push({
              ms: t, t: fmtHm(t, e.timestamp), cat: String(e.kategori || '-'),
              desc: String(e.keterangan || '-'), src: String(e.sumberDana || '-'),
              drw, a: amt
            });
          }
        });

        sales.sort((a, b) => (a.ms || 0) - (b.ms || 0));
        expenses.sort((a, b) => (a.ms || 0) - (b.ms || 0));
        kasbon.sort((a, b) => (a.ms || 0) - (b.ms || 0));
        const nonCashSales = qrisOnly + transferOnly;

        return {
          cutoff: cut, endMs: end,
          openingFloat,
          cashSales, qrisOnly, transferOnly, nonCashSales,
          totalRevenue: cashSales + nonCashSales,
          cashExpense, qrisExpense, totalExpense: cashExpense + qrisExpense,
          shiftKasbon, targetCash: openingFloat + cashSales - cashExpense,
          sales, expenses, kasbon
        };
      },

      buildSnapshot(bd, fromMs, toMs) {
        const stripSale = s => ({ t: s.t, id: s.id, loc: String(s.loc || '').slice(0, 24), nm: String(s.nm || '').slice(0, 24), m: s.m, a: s.a, k: s.k ? 1 : 0 });
        const stripExp = e => ({ t: e.t, cat: String(e.cat || '').slice(0, 20), desc: String(e.desc || '').slice(0, 48), src: String(e.src || '').slice(0, 20), drw: e.drw ? 1 : 0, a: e.a });
        const stripKb = k => ({ t: k.t, id: k.id, loc: String(k.loc || '').slice(0, 20), nm: String(k.nm || '').slice(0, 24), a: k.a });
        const MAX_S = 300, MAX_E = 150, MAX_K = 100;
        const truncated = (bd.sales.length > MAX_S) || (bd.expenses.length > MAX_E) || (bd.kasbon.length > MAX_K);
        const snap = {
          v: 2, fromMs: Number(fromMs) || 0, toMs: Number(toMs) || Date.now(),
          openingFloat: Number(bd.openingFloat) || 0,
          sales: bd.sales.slice(0, MAX_S).map(stripSale),
          expenses: bd.expenses.slice(0, MAX_E).map(stripExp),
          kasbon: bd.kasbon.slice(0, MAX_K).map(stripKb),
          truncated
        };
        while (JSON.stringify(snap).length > 44000 && snap.sales.length > 20) {
          snap.sales = snap.sales.slice(0, Math.floor(snap.sales.length * 0.8));
          snap.truncated = true;
        }
        return snap;
      }
    };

    function updateModernDashboard(precomputedSm = null) {
      const sm = precomputedSm || ShiftEngine.getCurrentShiftMetrics();
      const cashTotal = sm.cashSales;
      const qrisTotal = sm.qrisSales;
      const totalIncome = sm.totalRevenue;
      const totalCashExpense = sm.cashExpense;
      const totalExpense = sm.totalExpense;
      const estNetCashDrawer = sm.targetCash;

      // Card 1: Total Pemasukan Shift (dengan Odometer Micro-Physics Fitur 3)
      if (typeof animateMoneyElement === 'function') {
        animateMoneyElement('metricTotalIncome', totalIncome);
      } else {
        const totalIncomeEl = document.getElementById('metricTotalIncome');
        if (totalIncomeEl) totalIncomeEl.textContent = formatRupiah(totalIncome);
      }
      const btnSettle = document.getElementById('btnCardSettlement');
      if (btnSettle) btnSettle.title = `Tutup Shift & Rekonsiliasi Kas (${sm.shiftOrdersLunas.length} transaksi shift ini)`;

      // Subline shift berjalan di header Kasir
      const shiftStartEl = document.getElementById('kasirShiftStartText');
      if (shiftStartEl && sm.cutoff) {
        const cDate = new Date(sm.cutoff);
        const cStr = cDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        shiftStartEl.textContent = `Shift sejak ${cStr}`;
      }

      // Kalkulasi Pengeluaran Shift & Estimasi Uang Fisik Kasir di Laci
      const expEl = document.getElementById('metricCashExpense');
      if (expEl) expEl.textContent = formatRupiah(totalCashExpense);
      const netCashEl = document.getElementById('metricNetCashDrawer');
      if (netCashEl) {
        if (typeof animateMoneyElement === 'function') {
          animateMoneyElement('metricNetCashDrawer', estNetCashDrawer);
        } else {
          netCashEl.textContent = formatRupiah(estNetCashDrawer);
        }
        netCashEl.className = estNetCashDrawer < 0
          ? 'font-mono tabular-nums font-semibold text-rose-600'
          : 'font-mono tabular-nums font-semibold text-slate-900';
      }
      const openingFloatVal = sm.openingFloat !== undefined ? sm.openingFloat : 100000;
      const floatHintEl = document.getElementById('metricOpeningFloatHint');
      if (floatHintEl) {
        floatHintEl.textContent = `Modal awal: ${formatRupiah(openingFloatVal)}`;
      }
      const netCashRow = document.getElementById('metricNetCashRow');
      if (netCashRow) {
        netCashRow.title = `Modal awal: ${formatRupiah(openingFloatVal)} — klik untuk settlement`;
      }

      const headerExpBadge = document.getElementById('badgePengeluaranToday');
      if (headerExpBadge) headerExpBadge.textContent = formatRupiah(totalExpense);

      // Card 2: Pembayaran Belum Lunas (Campuran Open Tab & Kasbon)
      const openTabOrders = appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL');
      const openTabSum = openTabOrders.reduce((sum, o) => sum + (Number(o.totalPrice) || 0), 0);
      const piutangSum = appState.piutangAktif.reduce((sum, p) => sum + (Number(p.total_tagihan) || 0), 0);
      const totalUnpaid = openTabSum + piutangSum;

      if (typeof animateMoneyElement === 'function') {
        animateMoneyElement('metricUnpaid', totalUnpaid);
      } else {
        const unpaidEl = document.getElementById('metricUnpaid');
        if (unpaidEl) unpaidEl.textContent = formatRupiah(totalUnpaid);
      }

      // Group Open Tab by Location
      const openTabsByLoc = {};
      openTabOrders.forEach(o => {
        if (!openTabsByLoc[o.location]) {
          openTabsByLoc[o.location] = { location: o.location, customer: o.customerName || 'Tamu', total: 0, count: 0 };
        }
        openTabsByLoc[o.location].total += Number(o.totalPrice) || 0;
        openTabsByLoc[o.location].count++;
      });
      const openTabLocList = Object.values(openTabsByLoc);

      const tabCountBadge = document.getElementById('metricUnpaidTabCount');
      if (tabCountBadge) tabCountBadge.textContent = `${openTabLocList.length} tab`;
      const kasbonCountBadge = document.getElementById('metricUnpaidKasbonCount');
      if (kasbonCountBadge) kasbonCountBadge.textContent = `${appState.piutangAktif.length} kasbon`;
      const headerOpenTabBadge = document.getElementById('headerBadgeOpenTabCount');
      if (headerOpenTabBadge) headerOpenTabBadge.textContent = openTabLocList.length;

      const unpaidFeedEl = document.getElementById('unpaidCustomerListFeed');
      if (unpaidFeedEl) {
        let feedHtml = '';
        if (openTabLocList.length === 0 && appState.piutangAktif.length === 0) {
          feedHtml = '<div class="text-slate-400 text-xs py-2 text-center">Semua tagihan lunas</div>';
        } else {
          openTabLocList.forEach(t => {
            feedHtml += `<div onclick="openCheckoutTabModal('${t.location}')" class="flex items-center justify-between px-2 py-1.5 rounded-[10px] bg-amber-50/70 hover:bg-amber-100/70 border border-amber-100 cursor-pointer transition">
              <div class="flex items-center gap-1.5 truncate">
                <span class="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
                <span class="font-medium text-slate-800 truncate">${escapeHtml(t.location)} · ${escapeHtml(t.customer)}</span>
              </div>
              <span class="font-mono tabular-nums font-semibold text-amber-800 shrink-0">${formatRupiah(t.total)}</span>
            </div>`;
          });
          appState.piutangAktif.forEach(p => {
            feedHtml += `<div onclick="openModal('modalPiutang')" class="flex items-center justify-between px-2 py-1.5 rounded-[10px] bg-rose-50/70 hover:bg-rose-100/70 border border-rose-100 cursor-pointer transition">
              <div class="flex items-center gap-1.5 truncate">
                <span class="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
                <span class="font-medium text-slate-800 truncate">${escapeHtml(p.nama_pelanggan)}</span>
              </div>
              <span class="font-mono tabular-nums font-semibold text-rose-700 shrink-0">${formatRupiah(p.total_tagihan)}</span>
            </div>`;
          });
        }
        unpaidFeedEl.innerHTML = feedHtml;
      }

      const unpaidFooterEl = document.getElementById('unpaidDetailFooter');
      if (unpaidFooterEl) {
        unpaidFooterEl.classList.toggle('hidden', openTabLocList.length === 0 && appState.piutangAktif.length === 0);
      }

      // Card 3: Dynamic Assistant Greetings & Live Sheets Announcements
      const hour = new Date().getHours();
      const titleEl = document.getElementById('assistantGreetingTitle');
      const promptEl = document.getElementById('assistantDynamicPrompt');
      const pillEl = document.getElementById('cardNewsPill');

      // Ambil daftar pengumuman aktif yang cocok dengan waktu saat ini
      const activeAnnouncements = (Array.isArray(appState.pengumumanList) ? appState.pengumumanList : []).filter(item => {
        const isStatusAktif = !item.status || String(item.status).trim().toUpperCase() === 'AKTIF' || String(item.status).trim().toUpperCase() === 'YA' || String(item.status).trim() === '1';
        return isStatusAktif && (item.judul || item.pesan) && isAnnouncementActiveAtCurrentTime(item.waktu);
      });

      // Rotasi otomatis setiap 10 menit jika ada beberapa pesan aktif
      const nowMs = Date.now();
      if (activeAnnouncements.length > 1 && nowMs - lastAnnouncementRotationMs > 600000) {
        currentAnnouncementIdx = (currentAnnouncementIdx + 1) % activeAnnouncements.length;
        lastAnnouncementRotationMs = nowMs;
      }

      if (titleEl && promptEl) {
        if (pillEl) pillEl.textContent = 'Info hari ini';
        if (activeAnnouncements.length > 0) {
          const selected = activeAnnouncements[currentAnnouncementIdx % activeAnnouncements.length];
          titleEl.textContent = selected.judul || 'Info hari ini';
          promptEl.textContent = selected.pesan || selected.isi_pesan || 'Selamat bertugas hari ini.';
        } else {
          if (hour >= 5 && hour < 11) {
            titleEl.textContent = 'Persiapan shift pagi';
            promptEl.textContent = 'Kalibrasi grinder 1:2 (25–28 detik) dan cek stok es serta susu sebelum jam ramai.';
          } else if (hour >= 11 && hour < 15) {
            titleEl.textContent = 'Jam ramai siang';
            promptEl.textContent = 'Antrean meningkat — tawarkan camilan pendamping untuk pesanan minuman.';
          } else if (hour >= 15 && hour < 19) {
            titleEl.textContent = 'Shift sore';
            promptEl.textContent = 'Cek kembali stok susu, biji kopi, dan bahan baku menjelang malam.';
          } else {
            titleEl.textContent = 'Persiapan tutup shift';
            promptEl.textContent = 'Pastikan seluruh Open Tab terselesaikan dan cek rekonsiliasi kas laci.';
          }
        }
      }

      // Card 4: 30-Day Sales Trend & Top 3 / Slow Moving
      renderCard4Analytics();
    }

    let _lastCard4AnalyticsSig = '';
    function renderCard4Analytics(force = false) {
      const now = new Date();
      const padZero = n => String(n).padStart(2, '0');
      const todayKey = `${now.getFullYear()}-${padZero(now.getMonth() + 1)}-${padZero(now.getDate())}`;
      const ordList = Array.isArray(appState.orders) ? appState.orders : [];
      let paidCnt = 0, paidSum = 0;
      for (let i = 0; i < ordList.length; i++) {
        const o = ordList[i];
        if (o && o.paymentStatus === 'LUNAS' && o.status !== 'BATAL') {
          paidCnt++;
          paidSum += Number(o.totalPrice) || 0;
        }
      }
      const catLen = Array.isArray(MENU_CATALOG) ? MENU_CATALOG.length : 0;
      const nextSig = `${todayKey}|${ordList.length}|${paidCnt}|${paidSum}|${catLen}`;
      const modalElCheck = document.getElementById('modalSalesTrend');
      const trendModalOpen = modalElCheck && !modalElCheck.classList.contains('hidden');
      if (!force && !trendModalOpen && _lastCard4AnalyticsSig === nextSig) {
        return;
      }
      _lastCard4AnalyticsSig = nextSig;

      // 1. Hitung penjualan 30 hari terakhir
      const days = [];
      const dailyMap = {};

      for (let i = 29; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const ymd = `${d.getFullYear()}-${padZero(d.getMonth() + 1)}-${padZero(d.getDate())}`;
        dailyMap[ymd] = 0;
        days.push({ ymd: ymd, dayNum: d.getDate(), total: 0 });
      }

      // Hitung dari order lunas riil (Mendukung format DD/MM/YYYY HH:mm maupun ISO)
      let totalRealOrdersFound = 0;
      appState.orders.forEach(o => {
        if (o.paymentStatus === 'LUNAS' && o.status !== 'BATAL') {
          const dateObj = parseOrderTimestampToDateObj(o.timestamp, o.createdAtMs);
          if (dateObj && !isNaN(dateObj.getTime()) && dateObj.getTime() > 0) {
            const ymd = `${dateObj.getFullYear()}-${padZero(dateObj.getMonth() + 1)}-${padZero(dateObj.getDate())}`;
            if (dailyMap.hasOwnProperty(ymd)) {
              dailyMap[ymd] += (Number(o.totalPrice) || 0);
              totalRealOrdersFound++;
            }
          }
        }
      });

      days.forEach(d => {
        d.total = dailyMap[d.ymd] || 0;
      });

      // Bandingkan 7 hari terakhir vs 7 hari sebelumnya
      const last7Days = days.slice(-7).reduce((acc, d) => acc + d.total, 0);
      const prev7Days = days.slice(-14, -7).reduce((acc, d) => acc + d.total, 0);

      let diffPct = 0;
      if (prev7Days > 0) {
        diffPct = ((last7Days - prev7Days) / prev7Days) * 100;
      } else if (last7Days > 0) {
        diffPct = 100;
      }

      const trendBadgeEl = document.getElementById('salesTrendBadge');
      if (trendBadgeEl) {
        if (diffPct > 0) {
          trendBadgeEl.className = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200';
          trendBadgeEl.textContent = `+${diffPct.toFixed(1)}%`;
        } else if (diffPct < 0) {
          trendBadgeEl.className = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-rose-50 text-rose-700 border border-rose-200';
          trendBadgeEl.textContent = `${diffPct.toFixed(1)}%`;
        } else {
          trendBadgeEl.className = 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-slate-100 text-slate-600';
          trendBadgeEl.textContent = '0%';
        }
      }

      // Render SVG Bar Chart 30 Hari
      const chartContainer = document.getElementById('monthlySalesChartContainer');
      if (chartContainer) {
        const maxVal = Math.max(...days.map(d => d.total), 100000);
        const svgWidth = 280;
        const svgHeight = 58;
        const barWidth = 6;
        const gap = (svgWidth - (days.length * barWidth)) / (days.length - 1);

        let svgHtml = `<svg viewBox="0 0 ${svgWidth} ${svgHeight}" class="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="activeBarGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#2563EB" />
              <stop offset="100%" stop-color="#1D4ED8" />
            </linearGradient>
          </defs>`;

        days.forEach((d, idx) => {
          const h = Math.max(3, Math.round((d.total / maxVal) * (svgHeight - 10)));
          const x = Math.round(idx * (barWidth + gap));
          const y = svgHeight - h;
          const isToday = idx === days.length - 1;
          const fill = isToday ? 'url(#activeBarGrad)' : (d.total > 0 ? '#3B82F6' : '#E2E8F0');
          svgHtml += `<rect x="${x}" y="${y}" width="${barWidth}" height="${h}" rx="2.5" fill="${fill}">
            <title>${d.ymd}: ${formatRupiah(d.total)}</title>
          </rect>`;
        });
        svgHtml += '</svg>';
        chartContainer.innerHTML = svgHtml;
      }

      // 2. Hitung Top 3 Best Seller & Slow Moving
      const salesCountMap = {};
      const cardCatByName = new Map();
      const cardCatById = new Map();
      MENU_CATALOG.forEach(m => {
        salesCountMap[m.name] = 0;
        cardCatByName.set(String(m.name || '').trim().toLowerCase(), m);
        if (m.id) cardCatById.set(String(m.id), m);
      });

      appState.orders.forEach(o => {
        if (o && o.status !== 'BATAL' && o.status !== 'KADALUARSA' && Array.isArray(o.items)) {
          o.items.forEach(it => {
            const matched = resolveOrderMenuEntry(it, cardCatByName, cardCatById);
            const key = matched ? matched.name : String(it.name || '').trim();
            if (!key) return;
            salesCountMap[key] = (salesCountMap[key] || 0) + (Number(it.qty) || 1);
          });
        }
      });

      const sortedMenu = Object.entries(salesCountMap).sort((a, b) => b[1] - a[1]);
      const hasAnySold = sortedMenu.some(it => it[1] > 0);
      const top2 = sortedMenu.filter(it => it[1] > 0).slice(0, 2);
      const slow2 = sortedMenu.slice(-2).reverse();

      const top3El = document.getElementById('feedTop3BestSeller');
      if (top3El) {
        top3El.innerHTML = hasAnySold
          ? top2.map((it, idx) => `<div class="truncate text-xs text-slate-700"><span class="text-slate-400 font-mono">${idx + 1}.</span> ${escapeHtml(it[0])} <span class="text-emerald-700 font-mono font-semibold">${it[1]}</span></div>`).join('')
          : `<div class="text-slate-400 text-xs">Belum ada penjualan</div>`;
      }

      const slow3El = document.getElementById('feedTop3SlowMoving');
      if (slow3El) {
        slow3El.innerHTML = sortedMenu.length > 0
          ? slow2.map((it, idx) => `<div class="truncate text-xs text-slate-500"><span class="text-slate-400 font-mono">${idx + 1}.</span> ${escapeHtml(it[0])}${it[1] > 0 ? ` <span class="text-amber-700 font-mono">${it[1]}</span>` : ''}</div>`).join('')
          : `<div class="text-slate-400 text-xs">-</div>`;
      }

      const countCaptionEl = document.getElementById('salesTrendMenuCountCaption');
      if (countCaptionEl) {
        const soldMenuCount = sortedMenu.filter(it => it[1] > 0).length;
        countCaptionEl.textContent = `${soldMenuCount}/${sortedMenu.length} terjual`;
      }

      const modalEl = document.getElementById('modalSalesTrend');
      if (modalEl && !modalEl.classList.contains('hidden')) {
        renderSalesTrendModal();
      }
    }

    // =====================================================================
    // ANALISIS TREN PENJUALAN SEMUA MENU (MODAL INTERAKTIF KARTU 4)
    // =====================================================================
    const salesTrendState = {
      period: '30d',     // 'today' | '7d' | '30d' | 'all'
      sort: 'best',      // 'best' | 'slow' | 'revenue' | 'az'
      category: 'Semua',
      focusedMenuKey: '' // jika diisi, grafik 30 hari menampilkan tren harian menu tersebut
    };

    const CATEGORY_LABEL_MAP = {
      bc: 'Barista Choice',
      coffee: 'Coffee Series',
      latte: 'Non-Coffee: Latte',
      tea: 'Non-Coffee: Tea',
      squash: 'Non-Coffee: Squash',
      chef: 'Chef Approval',
      hangout: 'Hangout Meals',
      indomie: 'Indomie',
      snack: 'Snacks',
      manis: 'Kudapan Manis'
    };

    function formatMenuCategoryLabel(cat, mainTab) {
      const raw = String(cat || '').trim();
      const lower = raw.toLowerCase();
      if (CATEGORY_LABEL_MAP[lower]) return CATEGORY_LABEL_MAP[lower];
      if (raw) return raw;
      return mainTab === 'makanan' ? 'Makanan' : 'Minuman';
    }

    function openSalesTrendModal(initialSort) {
      if (initialSort && ['best', 'slow', 'revenue', 'az'].includes(initialSort)) {
        salesTrendState.sort = initialSort;
      }
      openModal('modalSalesTrend');
    }

    function setSalesTrendPeriod(period) {
      salesTrendState.period = period;
      renderSalesTrendModal();
    }

    function setSalesTrendSort(sortKey) {
      salesTrendState.sort = sortKey;
      renderSalesTrendModal();
    }

    function setSalesTrendCategory(cat) {
      salesTrendState.category = cat;
      renderSalesTrendModal();
    }

    function selectSalesTrendFocusMenu(menuName) {
      salesTrendState.focusedMenuKey = (salesTrendState.focusedMenuKey === menuName) ? '' : String(menuName || '');
      renderSalesTrendModal();
    }

    async function loadArchiveForSalesTrend(btn) {
      if (typeof loadArchiveHistoryFromServer === 'function') {
        await loadArchiveHistoryFromServer(btn);
        salesTrendState.period = 'all';
        renderCard4Analytics();
        renderSalesTrendModal();
      }
    }

    function resolveOrderMenuEntry(it, catalogByName, catalogById) {
      if (!it) return null;
      if (it.id && catalogById.has(String(it.id))) return catalogById.get(String(it.id));
      const rawName = String(it.name || '').trim();
      if (!rawName) return null;
      const lower = rawName.toLowerCase();
      if (catalogByName.has(lower)) return catalogByName.get(lower);
      const baseLower = rawName.replace(/\s*\(.*\)$/, '').trim().toLowerCase();
      if (catalogByName.has(baseLower)) return catalogByName.get(baseLower);
      return null;
    }

    function renderSalesTrendModal() {
      const now = new Date();
      const padZero = n => String(n).padStart(2, '0');
      const todayStartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const last7StartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
      const prev7StartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 13).getTime();
      const last30StartMs = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29).getTime();

      let periodStartMs = 0;
      if (salesTrendState.period === 'today') periodStartMs = todayStartMs;
      else if (salesTrendState.period === '7d') periodStartMs = last7StartMs;
      else if (salesTrendState.period === '30d') periodStartMs = last30StartMs;

      // Siapkan peta seluruh menu dari MENU_CATALOG
      const menuMap = new Map();
      const catalogByName = new Map();
      const catalogById = new Map();

      (Array.isArray(MENU_CATALOG) ? MENU_CATALOG : []).forEach(m => {
        const name = String(m.name || '').trim();
        if (!name) return;
        const entry = {
          id: String(m.id || name),
          name: name,
          category: String(m.category || '').trim(),
          categoryLabel: formatMenuCategoryLabel(m.category, m.mainTab),
          mainTab: String(m.mainTab || ''),
          price: Number(m.price) || 0,
          badge: String(m.badge || ''),
          isCatalog: true,
          qty: 0,
          revenue: 0,
          orderCount: 0,
          last7Qty: 0,
          prev7Qty: 0,
          dailyQty30: {},
          dailyRev30: {}
        };
        menuMap.set(name, entry);
        catalogByName.set(name.toLowerCase(), entry);
        if (m.id) catalogById.set(String(m.id), entry);
      });

      // Siapkan 30 hari terakhir untuk grafik harian
      const days30 = [];
      for (let i = 29; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const ymd = `${d.getFullYear()}-${padZero(d.getMonth() + 1)}-${padZero(d.getDate())}`;
        days30.push({
          ymd,
          label: `${padZero(d.getDate())}/${padZero(d.getMonth() + 1)}`,
          totalRev: 0,
          totalQty: 0
        });
      }
      const dayIndexByYmd = {};
      days30.forEach((d, idx) => { dayIndexByYmd[d.ymd] = idx; });

      let validOrdersInPeriod = 0;
      let totalRealOrdersAny = 0;

      (appState.orders || []).forEach(o => {
        if (!o || o.status === 'BATAL' || o.status === 'KADALUARSA' || !Array.isArray(o.items)) return;
        const dObj = parseOrderTimestampToDateObj(o.timestamp, o.createdAtMs);
        const orderMs = (dObj && !isNaN(dObj.getTime())) ? dObj.getTime() : 0;
        const ymd = orderMs > 0
          ? `${dObj.getFullYear()}-${padZero(dObj.getMonth() + 1)}-${padZero(dObj.getDate())}`
          : '';
        const inSelectedPeriod = (periodStartMs === 0) || (orderMs >= periodStartMs);
        if (inSelectedPeriod) validOrdersInPeriod++;
        totalRealOrdersAny++;

        const seenInOrder = new Set();
        o.items.forEach(it => {
          const qty = Math.max(1, Number(it.qty) || 1);
          let entry = resolveOrderMenuEntry(it, catalogByName, catalogById);
          if (!entry) {
            const customName = String(it.name || 'Menu Custom').trim();
            if (!menuMap.has(customName)) {
              entry = {
                id: 'custom_' + customName,
                name: customName,
                category: 'custom',
                categoryLabel: 'Menu custom',
                mainTab: '',
                price: Number(it.price) || 0,
                badge: 'Custom',
                isCatalog: false,
                qty: 0,
                revenue: 0,
                orderCount: 0,
                last7Qty: 0,
                prev7Qty: 0,
                dailyQty30: {},
                dailyRev30: {}
              };
              menuMap.set(customName, entry);
            } else {
              entry = menuMap.get(customName);
            }
          }

          const unitPrice = (Number(it.price) > 0) ? Number(it.price) : (entry.price || 0);
          const itemRev = qty * unitPrice;

          if (inSelectedPeriod) {
            entry.qty += qty;
            entry.revenue += itemRev;
            if (!seenInOrder.has(entry.name)) {
              entry.orderCount++;
              seenInOrder.add(entry.name);
            }
          }

          if (orderMs >= last7StartMs) {
            entry.last7Qty += qty;
          } else if (orderMs >= prev7StartMs && orderMs < last7StartMs) {
            entry.prev7Qty += qty;
          }

          if (ymd && dayIndexByYmd[ymd] !== undefined) {
            entry.dailyQty30[ymd] = (entry.dailyQty30[ymd] || 0) + qty;
            entry.dailyRev30[ymd] = (entry.dailyRev30[ymd] || 0) + itemRev;
            days30[dayIndexByYmd[ymd]].totalQty += qty;
            days30[dayIndexByYmd[ymd]].totalRev += itemRev;
          }
        });
      });

      // Fallback demo jika belum ada pesanan sama sekali
      if (totalRealOrdersAny === 0) {
        const demoWeights = [
          ['Es Kopi Susu Sejawat', 48, 42],
          ['V60 Specialty Gayo', 26, 22],
          ['Croissant Butter', 19, 15],
          ['Dirty Latte', 16, 14],
          ['Specialty Pour Over', 12, 13]
        ];
        demoWeights.forEach(([mName, q, prevQ]) => {
          const e = menuMap.get(mName);
          if (e) {
            e.qty = q;
            e.revenue = q * (e.price || 18000);
            e.last7Qty = Math.round(q * 0.35);
            e.prev7Qty = Math.round(prevQ * 0.3);
          }
        });
      }

      const allMenus = Array.from(menuMap.values());
      const grandTotalQty = allMenus.reduce((s, m) => s + m.qty, 0);
      const grandTotalRev = allMenus.reduce((s, m) => s + m.revenue, 0);
      const activeSoldMenus = allMenus.filter(m => m.qty > 0).length;
      const zeroSoldMenus = allMenus.filter(m => m.qty === 0).length;
      const topRankedByQty = [...allMenus].sort((a, b) => (b.qty - a.qty) || (b.revenue - a.revenue));
      const top1 = topRankedByQty[0];
      const maxQtyGlobal = Math.max(1, top1 ? top1.qty : 1);

      // Update 4 Kartu Ringkasan
      const setTxt = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
      setTxt('trendSummaryTotalQty', `${grandTotalQty} porsi`);
      setTxt('trendSummaryOrderCount', `dari ${validOrdersInPeriod} pesanan`);
      setTxt('trendSummaryTotalRev', formatRupiah(grandTotalRev));
      setTxt('trendSummaryActiveMenuCount', `${activeSoldMenus} dari ${allMenus.length} menu terjual`);
      if (top1 && top1.qty > 0) {
        const share = grandTotalQty > 0 ? ((top1.qty / grandTotalQty) * 100).toFixed(1) : '0.0';
        setTxt('trendSummaryTopMenuName', top1.name);
        setTxt('trendSummaryTopMenuMeta', `${top1.qty} porsi (${share}% total) • ${formatRupiah(top1.revenue)}`);
      } else {
        setTxt('trendSummaryTopMenuName', 'Belum ada');
        setTxt('trendSummaryTopMenuMeta', '0 porsi (0%)');
      }
      setTxt('trendSummaryZeroMenuCount', `${zeroSoldMenus} menu`);

      // Update Tombol Periode & Sortir
      document.querySelectorAll('#trendPeriodButtons button[data-period]').forEach(btn => {
        const active = btn.getAttribute('data-period') === salesTrendState.period;
        btn.className = active
          ? 'px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold shadow-2xs transition'
          : 'px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
      });
      document.querySelectorAll('#trendSortButtons button[data-sort]').forEach(btn => {
        const active = btn.getAttribute('data-sort') === salesTrendState.sort;
        btn.className = active
          ? 'px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold shadow-2xs transition'
          : 'px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 transition';
      });

      // Render Pill Kategori
      const catContainer = document.getElementById('trendCategoryPills');
      const uniqueCats = ['Semua', ...Array.from(new Set(allMenus.map(m => m.categoryLabel).filter(Boolean)))];
      if (!uniqueCats.includes(salesTrendState.category)) salesTrendState.category = 'Semua';
      if (catContainer) {
        catContainer.innerHTML = uniqueCats.map(c => {
          const active = salesTrendState.category === c;
          const safe = escapeHtml(c).replace(/'/g, "\\'");
          return `<button type="button" onclick="setSalesTrendCategory('${safe}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${active ? 'bg-slate-900 text-white border-slate-900 shadow-2xs' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">${escapeHtml(c)}</button>`;
        }).join('');
      }

      // Render Grafik Harian 30 Hari (Semua Menu atau Menu Terpilih)
      const focusedEntry = salesTrendState.focusedMenuKey ? menuMap.get(salesTrendState.focusedMenuKey) : null;
      const chartTitleEl = document.getElementById('trendDetailChartTitle');
      const chartBadgeEl = document.getElementById('trendDetailChartBadge');
      const resetFocusBtn = document.getElementById('btnResetFocusedMenu');
      const chartHintEl = document.getElementById('trendDetailChartHint');
      const modalChartEl = document.getElementById('trendModalChartContainer');
      const modalAxisEl = document.getElementById('trendModalChartAxis');

      const chartSeries = days30.map(d => {
        if (focusedEntry) {
          return {
            ymd: d.ymd,
            label: d.label,
            qty: focusedEntry.dailyQty30[d.ymd] || 0,
            rev: focusedEntry.dailyRev30[d.ymd] || 0
          };
        }
        return { ymd: d.ymd, label: d.label, qty: d.totalQty, rev: d.totalRev };
      });

      const seriesLast7 = chartSeries.slice(-7).reduce((s, x) => s + x.qty, 0);
      const seriesPrev7 = chartSeries.slice(-14, -7).reduce((s, x) => s + x.qty, 0);
      let seriesDiffPct = 0;
      if (seriesPrev7 > 0) seriesDiffPct = ((seriesLast7 - seriesPrev7) / seriesPrev7) * 100;
      else if (seriesLast7 > 0) seriesDiffPct = 100;

      if (chartTitleEl) {
        chartTitleEl.textContent = focusedEntry
          ? `Tren 30 hari: ${focusedEntry.name} (${focusedEntry.qty} porsi · ${formatRupiah(focusedEntry.revenue)})`
          : 'Tren harian 30 hari terakhir — semua menu';
      }
      if (resetFocusBtn) resetFocusBtn.classList.toggle('hidden', !focusedEntry);
      if (chartHintEl) chartHintEl.classList.toggle('hidden', !!focusedEntry);
      if (chartBadgeEl) {
        if (seriesDiffPct > 0) {
          chartBadgeEl.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200';
          chartBadgeEl.textContent = `+${seriesDiffPct.toFixed(1)}% (7H)`;
        } else if (seriesDiffPct < 0) {
          chartBadgeEl.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-rose-50 text-rose-700 border border-rose-200';
          chartBadgeEl.textContent = `${seriesDiffPct.toFixed(1)}% (7H)`;
        } else {
          chartBadgeEl.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-slate-200/70 text-slate-600';
          chartBadgeEl.textContent = '0% (7H)';
        }
      }

      if (modalChartEl) {
        const maxDayQty = Math.max(1, ...chartSeries.map(d => d.qty));
        const svgW = 600;
        const svgH = 92;
        const barW = 13;
        const gap = (svgW - (chartSeries.length * barW)) / (chartSeries.length - 1);
        let svg = `<svg viewBox="0 0 ${svgW} ${svgH}" class="w-full h-full overflow-visible">`;
        chartSeries.forEach((d, idx) => {
          const h = d.qty > 0 ? Math.max(6, Math.round((d.qty / maxDayQty) * (svgH - 18))) : 3;
          const x = Math.round(idx * (barW + gap));
          const y = svgH - h;
          const isToday = idx === chartSeries.length - 1;
          const fill = d.qty === 0 ? '#CBD5E1' : (isToday ? '#059669' : '#2563EB');
          const labelTop = d.qty > 0 ? `<text x="${x + barW / 2}" y="${Math.max(9, y - 3)}" text-anchor="middle" font-size="8.5" font-family="monospace" font-weight="bold" fill="#475569">${d.qty}</text>` : '';
          svg += `<g>
            ${labelTop}
            <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3.5" fill="${fill}">
              <title>${d.ymd}: ${d.qty} porsi (${formatRupiah(d.rev)})</title>
            </rect>
          </g>`;
        });
        svg += '</svg>';
        modalChartEl.innerHTML = svg;
      }
      if (modalAxisEl && chartSeries.length >= 30) {
        modalAxisEl.innerHTML = `
          <span>${escapeHtml(chartSeries[0].label)}</span>
          <span>${escapeHtml(chartSeries[9].label)}</span>
          <span>${escapeHtml(chartSeries[19].label)}</span>
          <span class="font-bold text-slate-600">Hari Ini (${escapeHtml(chartSeries[29].label)})</span>
        `;
      }

      // Filter & Urutkan Daftar Menu
      const searchQ = String(document.getElementById('trendSearchMenuInput')?.value || '').trim().toLowerCase();
      let filtered = allMenus.filter(m => {
        if (salesTrendState.category !== 'Semua' && m.categoryLabel !== salesTrendState.category) return false;
        if (searchQ && !m.name.toLowerCase().includes(searchQ) && !m.categoryLabel.toLowerCase().includes(searchQ)) return false;
        return true;
      });

      if (salesTrendState.sort === 'best') {
        filtered.sort((a, b) => (b.qty - a.qty) || (b.revenue - a.revenue) || a.name.localeCompare(b.name));
      } else if (salesTrendState.sort === 'slow') {
        filtered.sort((a, b) => (a.qty - b.qty) || (a.revenue - b.revenue) || a.name.localeCompare(b.name));
      } else if (salesTrendState.sort === 'revenue') {
        filtered.sort((a, b) => (b.revenue - a.revenue) || (b.qty - a.qty) || a.name.localeCompare(b.name));
      } else if (salesTrendState.sort === 'az') {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
      }

      // Peta peringkat asli berdasarkan jumlah terjual
      const rankMap = new Map();
      topRankedByQty.forEach((m, i) => rankMap.set(m.name, i + 1));

      const tbody = document.getElementById('salesTrendTableBody');
      if (tbody) {
        if (filtered.length === 0) {
          tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-slate-400 text-xs">Tidak ada menu yang cocok dengan pencarian / filter kategori.</td></tr>`;
        } else {
          tbody.innerHTML = filtered.map((m, idx) => {
            const globalRank = rankMap.get(m.name) || (idx + 1);
            const pctOfMax = Math.min(100, Math.round((m.qty / maxQtyGlobal) * 100));
            const sharePct = grandTotalQty > 0 ? ((m.qty / grandTotalQty) * 100).toFixed(1) : '0.0';
            const isFocused = salesTrendState.focusedMenuKey === m.name;
            const safeName = escapeHtml(m.name).replace(/'/g, "\\'");

            let rankBadge = `<span class="font-mono font-semibold text-xs text-slate-500">#${globalRank}</span>`;
            if (m.qty > 0 && globalRank === 1) rankBadge = `<span class="px-2 py-0.5 rounded-[10px] bg-amber-100 text-amber-800 font-mono font-bold text-xs">#1</span>`;
            else if (m.qty > 0 && globalRank === 2) rankBadge = `<span class="px-2 py-0.5 rounded-[10px] bg-slate-200 text-slate-800 font-mono font-bold text-xs">#2</span>`;
            else if (m.qty > 0 && globalRank === 3) rankBadge = `<span class="px-2 py-0.5 rounded-[10px] bg-orange-100 text-orange-800 font-mono font-bold text-xs">#3</span>`;
            else if (m.qty === 0) rankBadge = `<span class="px-1.5 py-0.5 rounded-[10px] bg-rose-50 text-rose-600 border border-rose-200 font-mono font-semibold text-xs">0x</span>`;

            // Indikator tren 7 hari terakhir vs 7 hari sebelumnya per menu
            let trend7Html = '<span class="text-xs font-mono text-slate-400">0%</span>';
            if (m.prev7Qty === 0 && m.last7Qty > 0) {
              trend7Html = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono font-semibold text-xs">+${m.last7Qty}p</span>`;
            } else if (m.prev7Qty > 0) {
              const dPct = ((m.last7Qty - m.prev7Qty) / m.prev7Qty) * 100;
              if (dPct > 0) trend7Html = `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono font-semibold text-xs">+${dPct.toFixed(0)}%</span>`;
              else if (dPct < 0) trend7Html = `<span class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-mono font-semibold text-xs">${dPct.toFixed(0)}%</span>`;
            }

            const barColor = m.qty === 0 ? 'bg-slate-200' : (globalRank <= 3 ? 'bg-emerald-500' : 'bg-blue-600');

            return `<tr onclick="selectSalesTrendFocusMenu('${safeName}')" title="Klik untuk melihat grafik tren harian ${escapeHtml(m.name)}" class="cursor-pointer transition ${isFocused ? 'bg-blue-50/90 ring-1 ring-inset ring-blue-400' : 'hover:bg-slate-50'}">
              <td class="py-2.5 px-3 whitespace-nowrap">${rankBadge}</td>
              <td class="py-2.5 px-3">
                <div class="font-semibold text-slate-800 text-xs sm:text-sm flex items-center gap-1.5">
                  <span>${escapeHtml(m.name)}</span>
                  ${m.qty === 0 ? '<span class="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 text-xs font-medium">Belum terjual</span>' : ''}
                  ${isFocused ? '<span class="px-1.5 py-0.5 rounded bg-blue-600 text-white text-xs font-medium">Grafik aktif</span>' : ''}
                </div>
                <div class="text-xs text-slate-400">${escapeHtml(m.categoryLabel)}</div>
              </td>
              <td class="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">${formatRupiah(m.price)}</td>
              <td class="py-2.5 px-3 text-center whitespace-nowrap">${trend7Html}</td>
              <td class="py-2.5 px-3">
                <div class="flex items-center justify-between text-xs font-mono mb-1">
                  <span class="font-semibold ${m.qty > 0 ? 'text-slate-900' : 'text-rose-500'}">${m.qty} porsi</span>
                  <span class="text-slate-400">${sharePct}%</span>
                </div>
                <div class="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div class="h-full rounded-full ${barColor} transition-all" style="width: ${m.qty > 0 ? Math.max(4, pctOfMax) : 0}%"></div>
                </div>
              </td>
              <td class="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">${formatRupiah(m.revenue)}</td>
            </tr>`;
          }).join('');
        }
      }

      const footerEl = document.getElementById('salesTrendFooterNote');
      if (footerEl) {
        const periodLabel = {
          today: 'Hari Ini',
          '7d': '7 Hari Terakhir',
          '30d': '30 Hari Terakhir',
          all: 'Semua Riwayat'
        }[salesTrendState.period] || '30 Hari Terakhir';
        footerEl.textContent = `Menampilkan ${filtered.length} dari ${allMenus.length} menu • Periode: ${periodLabel}`;
      }
      const trendQuickBadge = document.getElementById('trendMinimizedQuickBadge');
      if (trendQuickBadge) {
        trendQuickBadge.textContent = `${filtered.length} menu • ${grandTotalQty} porsi (${formatRupiah(grandTotalRev)})`;
      }
    }

    function updateHeaderMetrics() {
      const sm = ShiftEngine.getCurrentShiftMetrics();
      const cashTotal = sm.cashSales;
      const qrisTotal = sm.qrisSales;

      const occupiedTables = new Set();
      (appState.orders || []).forEach(o => {
        if (o && isPhysicalTableLocation(o.location) && typeof isOrderTableActive === 'function' && isOrderTableActive(o, o.location)) {
          occupiedTables.add(o.location);
        }
      });
      const physicalTableTotal = (typeof TABLE_CONFIG_LIST !== 'undefined' && Array.isArray(TABLE_CONFIG_LIST))
        ? TABLE_CONFIG_LIST.filter(t => t && (t.type === 'MEJA' || (!t.type && String(t.name || '').startsWith('Meja ')))).length || 11
        : 11;

      const setElText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      };

      if (typeof animateMoneyElement === 'function') {
        animateMoneyElement('metricCash', cashTotal);
        animateMoneyElement('metricQris', qrisTotal);
      } else {
        setElText('metricCash', formatRupiah(cashTotal));
        setElText('metricQris', formatRupiah(qrisTotal));
      }
      setElText('badgeRadarOccupied', `${occupiedTables.size}/${physicalTableTotal}`);
      updateModernDashboard(sm);

      const pendingCount = appState.orders.filter(o => o.status === 'MENUNGGU KONFIRMASI').length;
      const procOnlyCount = appState.orders.filter(o => o.status === 'DIPROSES').length;
      const readyOnlyCount = appState.orders.filter(o => o.status === 'SIAP SAJI').length;
      const activeKdsCount = procOnlyCount + readyOnlyCount;

      const bPending = document.getElementById('badgePendingKasir');
      if (bPending) {
        bPending.textContent = pendingCount;
        bPending.classList.toggle('hidden', pendingCount === 0);
      }

      const bActiveKds = document.getElementById('badgeActiveKds');
      if (bActiveKds) {
        bActiveKds.textContent = activeKdsCount;
        bActiveKds.classList.toggle('hidden', activeKdsCount === 0);
      }
      setElText('kdsActiveCountBadge', activeKdsCount);

      setElText('badgeKasbonCount', appState.piutangAktif.length);
      setElText('badgeHistoryCount', appState.orders.length);

      // Update badge segment tablet portrait (<1280px)
      setElText('tabCountPending', pendingCount);
      setElText('tabCountProcessing', procOnlyCount);
      setElText('tabCountReady', readyOnlyCount);
      const tabOpen = document.getElementById('tabCountOpenTab');
      if (tabOpen) {
        const openTabLocCount = new Set(appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL').map(o => o.location)).size;
        tabOpen.textContent = openTabLocCount;
      }
    }

    // NAVIGASI KOLOM KANBAN KHUSUS TABLET PORTRAIT & MOBILE (<1280px)
    let currentKanbanTabletView = 'all';
    function setKanbanTabletView(view) {
      currentKanbanTabletView = view;
      const col1 = document.getElementById('kanbanColPending');
      const col2 = document.getElementById('kanbanColProcessing');
      const col3 = document.getElementById('kanbanColReady');
      const col4 = document.getElementById('kanbanColOpenTab');
      const btnAll = document.getElementById('tabKanbanAll');
      const btnCol1 = document.getElementById('tabKanbanCol1');
      const btnCol2 = document.getElementById('tabKanbanCol2');
      const btnCol3 = document.getElementById('tabKanbanCol3');
      const btnCol4 = document.getElementById('tabKanbanCol4');

      const activeClass = 'flex-1 py-2 px-3 rounded-[10px] bg-slate-900 text-white text-center transition whitespace-nowrap';
      const inactiveClass = 'flex-1 py-2 px-2 rounded-[10px] text-slate-600 hover:text-slate-900 text-center transition whitespace-nowrap';

      if (btnAll) btnAll.className = view === 'all' ? activeClass : inactiveClass;
      if (btnCol1) btnCol1.className = view === 'col1' ? activeClass : inactiveClass;
      if (btnCol2) btnCol2.className = view === 'col2' ? activeClass : inactiveClass;
      if (btnCol3) btnCol3.className = view === 'col3' ? activeClass : inactiveClass;
      if (btnCol4) btnCol4.className = view === 'col4' ? activeClass : inactiveClass;

      if (col1) col1.classList.toggle('hidden', view !== 'all' && view !== 'col1');
      if (col2) col2.classList.toggle('hidden', view !== 'all' && view !== 'col2');
      if (col3) col3.classList.toggle('hidden', view !== 'all' && view !== 'col3');
      if (col4) col4.classList.toggle('hidden', view !== 'all' && view !== 'col4');
    }

    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1280) {
        document.getElementById('kanbanColPending')?.classList.remove('hidden');
        document.getElementById('kanbanColProcessing')?.classList.remove('hidden');
        document.getElementById('kanbanColReady')?.classList.remove('hidden');
        document.getElementById('kanbanColOpenTab')?.classList.remove('hidden');
      } else {
        setKanbanTabletView(currentKanbanTabletView);
      }
    });

    function renderCashierKanban() {
      const query = (document.getElementById('searchOrderInput')?.value || '').trim().toLowerCase();
      const matchQuery = (o) => {
        if (!query) return true;
        return (
          String(o.orderId).toLowerCase().includes(query) ||
          String(o.customerName).toLowerCase().includes(query) ||
          String(o.location).toLowerCase().includes(query)
        );
      };

      // 1. Kolom Menunggu Konfirmasi
      const pendingOrders = appState.orders.filter(o => o.status === 'MENUNGGU KONFIRMASI' && matchQuery(o));
      document.getElementById('countColPending').textContent = pendingOrders.length;
      const colPendingEl = document.getElementById('listColPending');

      const renderPendingCardHtml = (o) => {
          const mins = getElapsedMinutes(o.createdAtMs);
          const isLate = mins >= 10;
          const auth = o.selectedAuth || o.paymentMethod || 'QRIS';
          return `
            <div class="modern-card p-3.5 rounded-[14px] border border-slate-200 bg-white space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 text-sm font-semibold text-slate-900 truncate">
                    <span>${escapeHtml(o.location)}</span>
                    <span class="text-slate-300">·</span>
                    <span class="truncate">${escapeHtml(o.customerName)}</span>
                  </div>
                  <div class="font-mono text-xs text-slate-400">#${escapeHtml(String(o.orderId).slice(-6))}</div>
                </div>
                <span data-kanban-elapsed="1" data-created-ms="${o.createdAtMs || 0}" data-prefix="" data-suffix="m" class="px-2 py-0.5 rounded-full font-mono text-xs font-semibold shrink-0 ${isLate ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}">
                  ${mins}m
                </span>
              </div>

              <ul class="space-y-1 text-xs border-y border-slate-100 py-2">
                ${o.items.map(it => `
                  <li class="flex justify-between gap-2">
                    <div class="min-w-0">
                      <span class="font-mono font-semibold text-slate-900">${it.qty}x</span>
                      <span class="text-slate-800">${escapeHtml(it.name)}</span>
                      ${it.note ? `<div class="text-xs text-amber-700">Catatan: ${escapeHtml(it.note)}</div>` : ''}
                    </div>
                    <span class="font-mono tabular-nums text-slate-600 shrink-0">${it.price ? formatRupiah(it.price * it.qty) : ''}</span>
                  </li>
                `).join('')}
              </ul>

              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-500">Metode bayar</span>
                <span class="font-mono tabular-nums font-bold text-sm text-slate-900">${formatRupiah(o.totalPrice)}</span>
              </div>

              <div class="grid grid-cols-4 gap-1 text-xs font-medium">
                ${['Tunai', 'QRIS', 'Open Tab', 'Kasbon'].map(m => `
                  <button type="button" onclick="selectCardAuth('${o.orderId}', '${m}')" class="py-1.5 px-1 rounded-[10px] text-xs transition ${auth === m ? 'bg-blue-600 text-white font-semibold' : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'}">
                    ${m}
                  </button>
                `).join('')}
              </div>

              <div class="flex items-center gap-2 pt-0.5">
                <button type="button" onclick="confirmAndSendToBar('${o.orderId}')" class="flex-1 py-2 px-3 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition active:scale-95 inline-flex items-center justify-center gap-1.5">
                  ${uiIcon('check', 'ic-sm')}<span>Terima (${auth})</span>
                </button>
                <button type="button" onclick="cancelOrder('${o.orderId}')" class="py-2 px-3 rounded-[10px] bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 font-medium text-xs transition active:scale-95">
                  Batal
                </button>
              </div>
            </div>
          `;
      };
      DomPatcher.patchKeyedList(
        colPendingEl,
        pendingOrders,
        o => o.orderId,
        o => [o.status, o.paymentStatus, o.selectedAuth || o.paymentMethod, o.customerName, o.location, o.totalPrice, (o.items || []).length, getElapsedMinutes(o.createdAtMs) >= 10 ? 1 : 0].join('|'),
        renderPendingCardHtml,
        '<div class="p-6 text-center text-slate-400 text-xs rounded-[14px] border border-dashed border-slate-200 bg-white/60">Belum ada pesanan web</div>'
      );

      // 2. Kolom Diracik (Hanya status DIPROSES, tanpa GestureEngine)
      const processingOrders = appState.orders
        .filter(o => o.status === 'DIPROSES' && matchQuery(o))
        .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));

      const cntProcEl = document.getElementById('countColProcessing');
      if (cntProcEl) cntProcEl.textContent = processingOrders.length;
      const colProcEl = document.getElementById('listColProcessing');

      // 3. Kolom Siap Antar (Hanya status SIAP SAJI)
      const readyOrders = appState.orders
        .filter(o => o.status === 'SIAP SAJI' && matchQuery(o))
        .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));

      const cntReadyEl = document.getElementById('countColReady');
      if (cntReadyEl) cntReadyEl.textContent = readyOrders.length;
      const colReadyEl = document.getElementById('listColReady');

      const renderProcOrReadyCardHtml = (o) => {
          const isReady = o.status === 'SIAP SAJI';
          const mins = getElapsedMinutes(o.createdAtMs);
          const isLate = !isReady && mins >= 10;
          const doneCount = (o.items || []).filter(it => it.done).length;
          const totalCount = (o.items || []).length;
          const pct = Math.round((doneCount / (totalCount || 1)) * 100);
          return `
            <div class="modern-card p-3.5 rounded-[14px] border ${isLate ? 'border-rose-300 bg-rose-50/20' : (isReady ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200 bg-white')} space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 text-sm font-semibold text-slate-900 truncate">
                    <span>${escapeHtml(o.location)}</span>
                    <span class="text-slate-300">·</span>
                    <span class="truncate">${escapeHtml(o.customerName)}</span>
                  </div>
                  <div class="flex items-center gap-1.5 text-xs text-slate-400 font-mono">
                    <span>#${escapeHtml(String(o.orderId).slice(-6))}</span>
                    ${o.syncStatus === 'pending' ? '<span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-sans font-medium">Lokal</span>' : ''}
                  </div>
                </div>
                <span ${isReady ? '' : `data-kanban-elapsed="1" data-created-ms="${o.createdAtMs || 0}" data-prefix="" data-suffix="m"`} class="px-2 py-0.5 rounded-full text-xs font-mono font-semibold shrink-0 ${isReady ? 'bg-emerald-600 text-white' : (isLate ? 'bg-rose-600 text-white' : 'bg-blue-50 text-blue-700')}">
                  ${isReady ? 'Siap' : `${mins}m`}
                </span>
              </div>

              <ul class="space-y-1 text-xs border-y border-slate-100 py-2">
                ${o.items.map(it => `
                  <li class="flex items-start justify-between gap-2">
                    <span class="${it.done ? 'line-through text-slate-400' : 'text-slate-700'} min-w-0">
                      <strong class="font-mono font-semibold">${it.qty}x</strong> ${escapeHtml(it.name)}
                      ${it.options ? `<span class="text-xs text-slate-500">(${escapeHtml(it.options)})</span>` : ''}
                      ${it.note ? `<span class="text-xs text-amber-700">· ${escapeHtml(it.note)}</span>` : ''}
                    </span>
                    <span class="shrink-0 ${it.done ? 'text-emerald-600' : 'text-slate-300'}">${it.done ? uiIcon('check-sq', 'ic-sm') : uiIcon('square', 'ic-sm')}</span>
                  </li>
                `).join('')}
              </ul>

              <div class="flex items-center gap-2">
                <div class="flex-1 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                  <div class="${isReady ? 'bg-emerald-500' : 'bg-blue-600'} h-full" style="width: ${pct}%"></div>
                </div>
                <span class="font-mono text-xs font-semibold ${doneCount === totalCount ? 'text-emerald-700' : 'text-slate-600'}">${doneCount}/${totalCount}</span>
              </div>

              <div class="flex items-center justify-between pt-0.5 gap-1.5 flex-wrap">
                <span class="text-xs font-medium ${o.paymentStatus === 'LUNAS' ? 'text-emerald-700' : 'text-amber-700'}">
                  ${escapeHtml(o.paymentStatus)} · ${escapeHtml(o.paymentMethod)}
                </span>

                <div class="flex items-center gap-1">
                  <button type="button" onclick="ThermalPrinterEngine.printCustomerReceiptById('${escapeHtml(o.orderId)}')" title="Cetak struk" aria-label="Cetak struk" class="p-1.5 rounded-[10px] bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition">
                    ${uiIcon('printer', 'ic-sm')}
                  </button>
                  <button type="button" onclick="promptVoidOrder('${escapeHtml(o.orderId)}')" title="Void pesanan" aria-label="Void pesanan" class="p-1.5 rounded-[10px] bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 transition">
                    ${uiIcon('trash', 'ic-sm')}
                  </button>

                  ${isReady ? `
                    <button type="button" onclick="updateProductionStatus('${escapeHtml(o.orderId)}', 'SELESAI')" class="py-1.5 px-3 rounded-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition active:scale-95">
                      Diantar
                    </button>
                  ` : `
                    <button type="button" onclick="updateProductionStatus('${escapeHtml(o.orderId)}', 'SIAP SAJI')" class="py-1.5 px-3 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition active:scale-95">
                      Siap saji
                    </button>
                  `}
                </div>
              </div>
            </div>
          `;
      };

      if (colProcEl) {
        DomPatcher.patchKeyedList(
          colProcEl,
          processingOrders,
          o => o.orderId,
          o => [o.orderId, o.status, o.paymentStatus, o.paymentMethod, o.syncStatus, getElapsedMinutes(o.createdAtMs) >= 10 ? 1 : 0, (o.items || []).map(i => (i.done ? '1' : '0')).join('')].join('|'),
          renderProcOrReadyCardHtml,
          '<div class="p-6 text-center text-slate-400 text-xs rounded-[14px] border border-dashed border-slate-200 bg-white/60">Belum ada racikan</div>'
        );
      }

      if (colReadyEl) {
        DomPatcher.patchKeyedList(
          colReadyEl,
          readyOrders,
          o => o.orderId,
          o => [o.orderId, o.status, o.paymentStatus, o.paymentMethod, o.syncStatus, (o.items || []).map(i => (i.done ? '1' : '0')).join('')].join('|'),
          renderProcOrReadyCardHtml,
          '<div class="p-6 text-center text-slate-400 text-xs rounded-[14px] border border-dashed border-slate-200 bg-white/60">Belum ada siap antar</div>'
        );
      }

      // 4. Kolom Open Tab (tampilkan seluruh nama tamu unik, catatan item, dan badge status berwarna)
      const openTabOrders = appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL' && matchQuery(o));
      const groupedByLocation = {};
      openTabOrders.forEach(o => {
        if (!groupedByLocation[o.location]) groupedByLocation[o.location] = [];
        groupedByLocation[o.location].push(o);
      });

      const tableKeys = Object.keys(groupedByLocation);
      document.getElementById('countColOpenTab').textContent = String(tableKeys.length);
      const colOpenTabEl = document.getElementById('listColOpenTab');

      const renderOpenTabCardHtml = (loc) => {
          const rounds = groupedByLocation[loc].sort((a, b) => (a.round || 1) - (b.round || 1));
          const totalTableBill = rounds.reduce((sum, r) => sum + (Number(r.totalPrice) || 0), 0);
          const uniqueGuests = [...new Set(rounds.map(r => String(r.customerName || '').trim()).filter(Boolean))].join(', ') || 'Tamu';
          const safeCustomer = String(rounds[0].customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          const safeLoc = String(loc).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
          const statusBadgeCls = (st) => {
            if (st === 'SIAP SAJI') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
            if (st === 'SELESAI') return 'bg-slate-100 text-slate-700 border-slate-200';
            if (st === 'MENUNGGU KONFIRMASI') return 'bg-rose-50 text-rose-700 border-rose-200';
            return 'bg-blue-50 text-blue-700 border-blue-200';
          };

          return `
            <div class="modern-card p-3.5 rounded-[14px] border border-slate-200 border-l-4 border-l-amber-500 bg-white space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 text-sm font-semibold text-slate-900 truncate" title="${escapeHtml(uniqueGuests)}">
                    <span>${escapeHtml(loc)}</span>
                    <span class="text-slate-300">·</span>
                    <span class="truncate">${escapeHtml(uniqueGuests)}</span>
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                  ${rounds.length} tiket
                </span>
              </div>

              <div class="space-y-1.5 border-y border-slate-100 py-2">
                ${rounds.map((r, idx) => `
                  <div class="p-2 rounded-[10px] bg-slate-50 border border-slate-100 text-xs">
                    <div class="flex items-center justify-between mb-1 gap-1">
                      <span class="font-mono font-semibold text-slate-800">R${r.round || (idx + 1)} <span class="text-slate-400 font-normal">#${escapeHtml(String(r.orderId).slice(-6))}</span></span>
                      <div class="flex items-center gap-1">
                        <span class="px-1.5 py-0.5 rounded-full text-xs font-medium border ${statusBadgeCls(r.status)}">${escapeHtml(r.status)}</span>
                        <button type="button" onclick="promptVoidOrder('${escapeHtml(r.orderId)}')" title="Void ronde ini" aria-label="Void ronde ini" class="p-1 text-rose-500 hover:text-rose-700">${uiIcon('trash', 'ic-sm')}</button>
                      </div>
                    </div>
                    <ul class="space-y-0.5 text-slate-600 text-xs">
                      ${r.items.map(it => `<li>${it.qty}x ${escapeHtml(it.name)}${it.options ? ` <span class="text-slate-500">(${escapeHtml(it.options)})</span>` : ''}${it.note ? ` <span class="text-amber-700">· ${escapeHtml(it.note)}</span>` : ''}</li>`).join('')}
                    </ul>
                  </div>
                `).join('')}
              </div>

              <div class="flex items-center justify-between">
                <span class="text-xs text-slate-500">Total tagihan</span>
                <span class="font-mono tabular-nums font-bold text-sm text-slate-900">${formatRupiah(totalTableBill)}</span>
              </div>

              <div class="grid grid-cols-2 gap-2 pt-0.5">
                <button type="button" onclick="openPosModal('${safeLoc}', '${safeCustomer}')" class="py-2 px-2.5 rounded-[10px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs transition active:scale-95 inline-flex items-center justify-center gap-1">
                  ${uiIcon('plus', 'ic-sm')}<span>Tambah</span>
                </button>
                <button type="button" onclick="openCheckoutTabModal('${safeLoc}')" class="py-2 px-2.5 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition active:scale-95 inline-flex items-center justify-center gap-1">
                  ${uiIcon('card', 'ic-sm')}<span>Bayar</span>
                </button>
              </div>
            </div>
          `;
      };
      DomPatcher.patchKeyedList(
        colOpenTabEl,
        tableKeys,
        loc => loc,
        loc => groupedByLocation[loc].map(r => `${r.orderId}@${r.status}@${r.totalPrice}@${r.customerName}@${(r.items || []).length}`).join(','),
        renderOpenTabCardHtml,
        '<div class="p-6 text-center text-slate-400 text-xs rounded-[14px] border border-dashed border-slate-200 bg-white/60">Belum ada open tab</div>'
      );
    }

    /*************************************************************************
     * N. RENDER KDS BARISTA
     *************************************************************************/
    

    function setKdsFilter(filterVal) {
      kdsFilter = filterVal;
      const activeKdsCls = 'px-3 py-1.5 rounded-[10px] bg-white text-slate-900 font-semibold text-xs shadow-card transition';
      const idleKdsCls = 'px-3 py-1.5 rounded-[10px] text-slate-600 hover:text-slate-900 font-medium text-xs transition';
      const elAll = document.getElementById('kdsFilterAll');
      const elProc = document.getElementById('kdsFilterProcess');
      const elReady = document.getElementById('kdsFilterReady');
      if (elAll) elAll.className = filterVal === 'ALL' ? activeKdsCls : idleKdsCls;
      if (elProc) elProc.className = filterVal === 'DIPROSES' ? activeKdsCls : idleKdsCls;
      if (elReady) elReady.className = filterVal === 'SIAP SAJI' ? activeKdsCls : idleKdsCls;
      renderBaristaKds();
    }

    function toggleBaristaViewOnly() {
      kdsViewOnly = !kdsViewOnly;
      const iconEl = document.getElementById('kdsModeIcon');
      const textEl = document.getElementById('kdsModeText');
      if (iconEl) iconEl.innerHTML = kdsViewOnly ? uiIcon('eye-off') : uiIcon('eye');
      if (textEl) textEl.textContent = kdsViewOnly ? 'Mode lihat aktif' : 'Mode lihat';
      const btn = iconEl ? iconEl.closest('button') : null;
      if (btn) {
        btn.className = kdsViewOnly
          ? 'px-3 py-1.5 rounded-[10px] bg-blue-50 border border-blue-200 text-blue-700 font-semibold text-xs transition flex items-center gap-1.5'
          : 'px-3 py-1.5 rounded-[10px] bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-medium text-xs transition flex items-center gap-1.5';
      }
      renderBaristaKds();
    }

    

    function renderBaristaKds() {
      const container = document.getElementById('kdsGridContainer');
      if (!container) return;
      const allActiveKds = appState.orders.filter(o => o.status === 'DIPROSES' || o.status === 'SIAP SAJI');
      const kdsCntEl = document.getElementById('kdsActiveCountBadge');
      if (kdsCntEl) kdsCntEl.textContent = String(allActiveKds.length);
      let kdsOrders = allActiveKds;

      if (kdsFilter !== 'ALL') {
        kdsOrders = kdsOrders.filter(o => o.status === kdsFilter);
      }

      kdsOrders.sort((a, b) => {
        if (a.isRushPriority && !b.isRushPriority) return -1;
        if (!a.isRushPriority && b.isRushPriority) return 1;
        return (a.createdAtMs || 0) - (b.createdAtMs || 0);
      });

      const nowMs = Date.now();
      const emptyKdsHtml = `
          <div class="col-span-full modern-card p-10 text-center space-y-2">
            <div class="w-12 h-12 mx-auto rounded-[14px] bg-slate-100 text-slate-500 flex items-center justify-center">${uiIcon('coffee', 'ic-lg')}</div>
            <h3 class="font-semibold text-base text-slate-900">Antrean racikan kosong</h3>
            <p class="text-xs text-slate-500 max-w-sm mx-auto">Pesanan yang diterima kasir akan tampil di layar ini secara otomatis.</p>
          </div>
        `;
      const renderKdsCardHtml = (o) => {
        const isReady = o.status === 'SIAP SAJI';
        const isRush = Boolean(o.isRushPriority);
        const stopwatch = formatStopwatchMMSS(o.createdAtMs);
        const elapsedSec = Math.max(0, Math.floor((Date.now() - (o.createdAtMs || Date.now())) / 1000));

        let topStrip = 'border-t-4 border-t-blue-600';
        let timerCls = 'bg-slate-100 text-slate-700';
        let statusPill = '';
        const slaTier = isReady ? 'ready' : (elapsedSec > 600 ? 'overdue' : (elapsedSec > 300 ? 'warn' : 'normal'));

        if (isReady) {
          topStrip = 'border-t-4 border-t-emerald-500';
          timerCls = 'bg-emerald-50 text-emerald-700';
          statusPill = '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Siap</span>';
        } else if (elapsedSec > 600) {
          topStrip = 'border-t-4 border-t-rose-500';
          timerCls = 'bg-rose-100 text-rose-700';
          statusPill = '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-600 text-white">Overdue</span>';
        } else if (isRush) {
          topStrip = 'border-t-4 border-t-amber-500';
          timerCls = 'bg-amber-100 text-amber-800';
          statusPill = '<span class="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">VIP</span>';
        } else if (elapsedSec > 300) {
          topStrip = 'border-t-4 border-t-amber-500';
          timerCls = 'bg-amber-50 text-amber-800';
          statusPill = '<span class="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">5m+</span>';
        }

        const totalItems = (o.items || []).length;
        const doneItems = (o.items || []).filter(it => it.done).length;
        const allItemsDone = totalItems > 0 && doneItems === totalItems;
        const displayLocation = escapeHtml(o.location || 'Pesanan');
        const isAlarmRingingForThis = (typeof OverdueAlarmEngine !== 'undefined') && OverdueAlarmEngine.isRinging && OverdueAlarmEngine.activeOrderId === o.orderId;

        return `
          <div data-kds-order="${escapeHtml(o.orderId)}" data-kds-tier="${slaTier}"
               class="modern-card rounded-[14px] border border-slate-200 ${topStrip} ${isRush ? 'card-rush-priority' : ''} overflow-hidden flex flex-col justify-between bg-white">
            <div>
              <!-- Header Kartu KDS Netral dengan Status Strip 4px -->
              <div class="p-3.5 border-b border-slate-100 space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 text-base font-bold text-slate-900 truncate">
                      <span>${displayLocation}</span>
                      <span class="text-slate-300 font-normal">·</span>
                      <span class="truncate font-semibold">${escapeHtml(o.customerName || 'Tamu')}</span>
                    </div>
                    <div class="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                      <span class="font-mono">#${escapeHtml(String(o.orderId).slice(-6))}</span>
                      ${statusPill}
                      ${o.syncStatus === 'pending' ? '<span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium">Lokal</span>' : ''}
                    </div>
                  </div>
                  <div class="flex items-center gap-1 shrink-0">
                    <span data-kds-stopwatch="${o.createdAtMs || 0}" class="px-2 py-0.5 rounded-full text-xs font-mono tabular-nums font-semibold ${timerCls}">${stopwatch}</span>
                    ${isAlarmRingingForThis ? `
                      <button type="button" onclick="OverdueAlarmEngine.dismiss('${escapeHtml(o.orderId)}')" title="Heningkan alarm" aria-label="Heningkan alarm" class="p-1.5 rounded-[10px] bg-rose-600 text-white transition active:scale-95">
                        ${uiIcon('bell-off', 'ic-sm')}
                      </button>
                    ` : ''}
                    <button type="button" onclick="toggleOrderRushPriority('${escapeHtml(o.orderId)}')" title="Prioritas Rush" aria-label="Prioritas Rush" class="p-1.5 rounded-[10px] border transition active:scale-95 ${isRush ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}">
                      ${uiIcon('flame', 'ic-sm')}
                    </button>
                    <button type="button" onclick="ThermalPrinterEngine.printBaristaCheckerById('${escapeHtml(o.orderId)}')" title="Cetak tiket bar" aria-label="Cetak tiket bar" class="p-1.5 rounded-[10px] bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 transition active:scale-95">
                      ${uiIcon('printer', 'ic-sm')}
                    </button>
                  </div>
                </div>
              </div>

              <!-- Bar Progres Racikan -->
              <div ondblclick="checkAllOrderItems('${escapeHtml(o.orderId)}')" title="Double-tap untuk ceklis semua" class="px-3.5 py-2 bg-slate-50 flex items-center justify-between text-xs border-b border-slate-100 select-none cursor-pointer">
                <span class="font-mono font-semibold ${allItemsDone ? 'text-emerald-700' : 'text-slate-600'}">${doneItems}/${totalItems} selesai</span>
                ${!kdsViewOnly && !allItemsDone ? `<button type="button" onclick="event.stopPropagation(); checkAllOrderItems('${escapeHtml(o.orderId)}')" class="text-xs font-semibold text-blue-600 hover:text-blue-800 transition">Ceklis semua</button>` : ''}
              </div>

              <!-- Daftar Item Racikan -->
              <div class="p-3.5 divide-y divide-slate-100">
                ${o.items.map((it, idx) => `
                  <div onclick="toggleItemChecklist('${escapeHtml(o.orderId)}', ${idx})" class="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2.5 ${kdsViewOnly ? '' : 'cursor-pointer hover:bg-slate-50 rounded-[10px] px-2 -mx-2 transition-colors'}">
                    <div class="flex items-start gap-2.5 min-w-0">
                      <span class="w-7 h-7 rounded-[10px] font-mono font-bold text-xs flex items-center justify-center shrink-0 ${it.done ? 'bg-slate-100 text-slate-400 line-through' : 'bg-blue-50 text-blue-700'}">
                        ${it.qty}x
                      </span>
                      <div class="space-y-0.5 min-w-0">
                        <div class="flex flex-wrap items-center gap-1.5 font-semibold text-sm ${it.done ? 'line-through text-slate-400' : 'text-slate-900'}">
                          <span>${escapeHtml(it.name)}</span>
                          ${/\bice\b/i.test(it.note || '') || /\bice\b/i.test(it.options || '') ? '<span class="px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-medium">Dingin</span>' : ''}
                          ${/\bhot\b/i.test(it.note || '') || /\bhot\b/i.test(it.options || '') ? '<span class="px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-medium">Panas</span>' : ''}
                        </div>
                        ${it.options ? `<div class="text-xs text-slate-500">${escapeHtml(it.options)}</div>` : ''}
                        ${it.note ? `<div class="inline-block px-2 py-0.5 rounded-[10px] text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">${escapeHtml(it.note)}</div>` : ''}
                      </div>
                    </div>
                    <span class="shrink-0 pt-0.5 ${it.done ? 'text-emerald-600' : 'text-slate-300'}">${it.done ? uiIcon('check-sq', 'ic-lg') : uiIcon('square', 'ic-lg')}</span>
                  </div>
                `).join('')}
              </div>
            </div>

            <!-- Tombol Aksi KDS -->
            <div class="p-3 bg-slate-50 border-t border-slate-100">
              ${kdsViewOnly ? `
                <div class="py-2 text-center font-medium text-xs text-slate-500">
                  ${isReady ? 'Siap saji di meja bar' : 'Sedang diracik barista'}
                </div>
              ` : isReady ? `
                <button type="button" onclick="updateProductionStatus('${o.orderId}', 'SELESAI')" class="w-full py-2.5 px-4 rounded-[10px] bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition active:scale-95 flex items-center justify-center gap-1.5">
                  ${uiIcon('check', 'ic-sm')}<span>Selesai diantar</span>
                </button>
              ` : allItemsDone ? `
                <button type="button" onclick="updateProductionStatus('${o.orderId}', 'SIAP SAJI')" class="w-full py-2.5 px-4 rounded-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition active:scale-95 flex items-center justify-center gap-1.5">
                  ${uiIcon('check', 'ic-sm')}<span>Tandai siap saji</span>
                </button>
              ` : `
                <button type="button" onclick="updateProductionStatus('${o.orderId}', 'SIAP SAJI')" class="w-full py-2.5 px-4 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition active:scale-95 flex items-center justify-center gap-1.5">
                  ${uiIcon('check', 'ic-sm')}<span>Tandai siap saji</span>
                </button>
              `}
            </div>
          </div>
        `;
      };
      DomPatcher.patchKeyedList(
        container,
        kdsOrders,
        o => o.orderId,
        o => {
          const elSec = Math.max(0, Math.floor((nowMs - (o.createdAtMs || nowMs)) / 1000));
          const tier = o.status === 'SIAP SAJI' ? 'ready' : (elSec > 600 ? 'overdue' : (elSec > 300 ? 'warn' : 'normal'));
          const ring = (typeof OverdueAlarmEngine !== 'undefined') && OverdueAlarmEngine.isRinging && OverdueAlarmEngine.activeOrderId === o.orderId;
          return [o.orderId, o.status, tier, Boolean(o.isRushPriority), o.syncStatus, ring, Boolean(typeof kdsViewOnly !== 'undefined' && kdsViewOnly), (o.items || []).map(i => `${i.qty}:${i.done ? 1 : 0}`).join(',')].join('|');
        },
        renderKdsCardHtml,
        emptyKdsHtml
      );
    }

    // Update detik stopwatch KDS secara in-place tanpa menghancurkan DOM setiap 1 detik (mencegah touch/click drop di Tablet Android)
    function updateKdsLiveTimers() {
      const container = document.getElementById('kdsGridContainer');
      if (!container) return;
      let needsFullRender = false;
      const nowMs = Date.now();

      container.querySelectorAll('[data-kds-order]').forEach(cardEl => {
        const oid = cardEl.getAttribute('data-kds-order');
        const prevTier = cardEl.getAttribute('data-kds-tier');
        const order = appState.orders.find(o => String(o.orderId) === String(oid));
        if (!order) {
          needsFullRender = true;
          return;
        }
        const elapsedSec = Math.max(0, Math.floor((nowMs - (order.createdAtMs || nowMs)) / 1000));
        const newTier = order.status === 'SIAP SAJI' ? 'ready' : (elapsedSec > 600 ? 'overdue' : (elapsedSec > 300 ? 'warn' : 'normal'));
        if (newTier !== prevTier) {
          needsFullRender = true;
          return;
        }
        const swEl = cardEl.querySelector('[data-kds-stopwatch]');
        if (swEl) {
          swEl.textContent = formatStopwatchMMSS(order.createdAtMs);
        }
      });

      if (needsFullRender) {
        renderBaristaKds();
      }
    }

    function switchPiutangTab(tab) {
      const vAktif = document.getElementById('viewPiutangAktif');
      const vArsip = document.getElementById('viewPiutangArsip');
      const bAktif = document.getElementById('tabBtnPiutangAktif');
      const bArsip = document.getElementById('tabBtnPiutangArsip');
      const activeTab = 'px-3.5 py-1.5 rounded-[10px] font-semibold text-xs bg-blue-600 text-white transition';
      const idleTab = 'px-3.5 py-1.5 rounded-[10px] font-medium text-xs text-slate-600 hover:text-slate-900 transition';

      if (tab === 'aktif') {
        if (vAktif) vAktif.classList.remove('hidden');
        if (vArsip) vArsip.classList.add('hidden');
        if (bAktif) bAktif.className = activeTab;
        if (bArsip) bArsip.className = idleTab;
        renderPiutangCustomerList();
        renderPiutangDetailPanel();
      } else {
        if (vAktif) vAktif.classList.add('hidden');
        if (vArsip) vArsip.classList.remove('hidden');
        if (bAktif) bAktif.className = idleTab;
        if (bArsip) bArsip.className = activeTab;
        renderPiutangArsipList();
      }
    }

    function renderPiutangTables() {
      const sumAktif = (appState.piutangAktif || []).reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
      const sumArsip = (appState.piutangArsip || []).reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
      const activeSumEl = document.getElementById('piutangActiveSum');
      const archivedSumEl = document.getElementById('piutangArchivedSum');
      if (activeSumEl) activeSumEl.textContent = formatRupiah(sumAktif);
      if (archivedSumEl) archivedSumEl.textContent = formatRupiah(sumArsip);

      renderPiutangCustomerList();
      renderPiutangDetailPanel();
      renderPiutangArsipList();
    }

    function renderPiutangCustomerList() {
      const container = document.getElementById('piutangCustomerListContainer');
      if (!container) return;
      const groups = getGroupedActivePiutang(piutangState.searchQuery);

      const badgeEl = document.getElementById('piutangCustomerCountBadge');
      if (badgeEl) badgeEl.textContent = `${groups.length} Orang`;

      // Otomatis pilih pelanggan pertama jika belum ada seleksi atau seleksi hilang
      if (groups.length > 0) {
        if (!piutangState.selectedCustomer || !groups.some(g => g.customerName === piutangState.selectedCustomer)) {
          piutangState.selectedCustomer = groups[0].customerName;
          piutangState.selectedOrderIds.clear();
          groups[0].records.forEach(r => piutangState.selectedOrderIds.add(String(r.order_id)));
          piutangState.partialPayAmount = groups[0].totalDebt;
        }
      } else {
        piutangState.selectedCustomer = null;
        piutangState.selectedOrderIds.clear();
        piutangState.partialPayAmount = 0;
      }

      if (groups.length === 0) {
        container.innerHTML = `
          <div class="py-12 px-4 text-center text-slate-400">
            <div class="w-11 h-11 mx-auto rounded-[14px] bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2">${uiIcon('check', 'ic-lg')}</div>
            <p class="font-semibold text-slate-700 text-sm">${piutangState.searchQuery ? 'Tidak ada hasil pencarian' : 'Buku kasbon bersih'}</p>
            <p class="text-xs text-slate-500 mt-1">${piutangState.searchQuery ? 'Coba cari dengan nama atau nota lain.' : 'Semua tagihan kasbon telah lunas.'}</p>
          </div>
        `;
        return;
      }

      container.innerHTML = groups.map(g => {
        const isSelected = g.customerName === piutangState.selectedCustomer;
        const safeCustAttr = String(g.customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `
          <div onclick="selectPiutangCustomer('${safeCustAttr}')" class="p-3 rounded-[10px] border transition-all cursor-pointer ${
            isSelected
              ? 'bg-blue-50/70 border-blue-400 ring-1 ring-blue-300'
              : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
          }">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full ${isSelected ? 'bg-blue-600' : 'bg-rose-500'} shrink-0"></span>
                  <h4 class="font-semibold text-xs text-slate-900 truncate">${escapeHtml(g.customerName)}</h4>
                </div>
                <div class="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                  <span class="font-mono">${g.records.length} nota</span>
                  <span>·</span>
                  <span class="truncate">Tempo: ${escapeHtml(g.oldestDueDate || '-')}</span>
                </div>
              </div>
              <div class="text-right shrink-0">
                <span class="font-semibold text-xs text-rose-600 font-mono tabular-nums">${formatRupiah(g.totalDebt)}</span>
                <div class="mt-1">
                  <button type="button" onclick="event.stopPropagation(); sendCustomerWhatsAppReminder('${safeCustAttr}')" class="px-2 py-0.5 rounded-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-medium border border-emerald-200 inline-flex items-center gap-1 transition active:scale-95" title="Kirim pengingat WhatsApp">
                    ${uiIcon('chat', 'ic-sm')}<span>WA</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    function renderPiutangDetailPanel() {
      const panel = document.getElementById('piutangDetailPanel');
      if (!panel) return;

      if (!piutangState.selectedCustomer) {
        panel.innerHTML = `
          <div class="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 min-h-[360px]">
            <div class="w-12 h-12 rounded-[14px] bg-slate-100 text-slate-500 flex items-center justify-center mb-3">${uiIcon('user', 'ic-lg')}</div>
            <h4 class="font-semibold text-slate-700 text-sm">Pilih pelanggan kasbon</h4>
            <p class="text-xs text-slate-500 mt-1 max-w-xs">
              Pilih nama pelanggan di kiri untuk melihat rincian nota atau mencatat pelunasan.
            </p>
          </div>
        `;
        return;
      }

      const group = getGroupedActivePiutang().find(g => g.customerName === piutangState.selectedCustomer);
      if (!group || group.records.length === 0) {
        panel.innerHTML = `
          <div class="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 min-h-[360px]">
            <div class="w-12 h-12 rounded-[14px] bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">${uiIcon('check', 'ic-lg')}</div>
            <h4 class="font-semibold text-emerald-800 text-sm">Kasbon sudah lunas</h4>
            <p class="text-xs text-slate-500 mt-1">Semua kasbon atas nama <strong>${escapeHtml(piutangState.selectedCustomer)}</strong> telah dilunasi.</p>
          </div>
        `;
        return;
      }

      const selectedCount = piutangState.selectedOrderIds.size;
      const allSelected = group.records.length > 0 && selectedCount === group.records.length;
      const selectedTotal = group.records
        .filter(r => piutangState.selectedOrderIds.has(String(r.order_id)))
        .reduce((s, r) => s + Number(r.total_tagihan || 0), 0);

      const modeAActive = piutangState.settlementMode === 'ticket';
      const modeBActive = piutangState.settlementMode === 'nominal';

      panel.innerHTML = `
        <div class="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-[10px] bg-blue-100 text-blue-800 flex items-center justify-center font-bold text-xs">
              ${escapeHtml(group.customerName.charAt(0).toUpperCase())}
            </div>
            <div>
              <h4 class="font-semibold text-sm text-slate-900 leading-tight">${escapeHtml(group.customerName)}</h4>
              <span class="text-xs text-slate-500">${group.records.length} nota kasbon aktif</span>
            </div>
          </div>
          <div class="flex items-center gap-2.5">
            <button type="button" onclick="sendCustomerWhatsAppReminder('${String(group.customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" class="px-2.5 py-1.5 rounded-[10px] bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 text-xs font-medium inline-flex items-center gap-1 transition active:scale-95">
              ${uiIcon('chat', 'ic-sm')}<span>Kirim rekap WA</span>
            </button>
            <div class="text-right">
              <div class="text-xs text-slate-500">Total kasbon</div>
              <div class="font-mono tabular-nums font-bold text-sm text-rose-600">${formatRupiah(group.totalDebt)}</div>
            </div>
          </div>
        </div>

        <div class="px-4 py-2 bg-white border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <span class="text-xs font-medium text-slate-500">Mode pelunasan</span>
          <div class="inline-flex p-0.5 rounded-[10px] bg-slate-100 border border-slate-200 text-xs">
            <button type="button" onclick="setPiutangSettlementMode('ticket')" class="px-3 py-1 rounded-[10px] font-medium text-xs transition ${
              modeAActive ? 'bg-white text-slate-900 font-semibold shadow-card' : 'text-slate-600 hover:text-slate-900'
            }">
              Pilih nota (${selectedCount})
            </button>
            <button type="button" onclick="setPiutangSettlementMode('nominal')" class="px-3 py-1 rounded-[10px] font-medium text-xs transition ${
              modeBActive ? 'bg-white text-slate-900 font-semibold shadow-card' : 'text-slate-600 hover:text-slate-900'
            }">
              Cicilan nominal
            </button>
          </div>
        </div>

        <div class="p-3.5 overflow-y-auto flex-1 space-y-3">
          ${modeAActive ? `
            <div class="flex items-center justify-between text-xs px-1">
              <span class="text-slate-500">Centang nota yang dilunasi</span>
              <button type="button" onclick="toggleAllCustomerTickets(${!allSelected})" class="text-blue-600 hover:text-blue-800 font-semibold text-xs">
                ${allSelected ? 'Hapus centang semua' : 'Centang semua'}
              </button>
            </div>

            <div class="space-y-2 max-h-[32vh] overflow-y-auto pr-1">
              ${group.records.map(r => {
                const isChecked = piutangState.selectedOrderIds.has(String(r.order_id));
                return `
                  <label class="flex items-start gap-2.5 p-2.5 rounded-[10px] border transition cursor-pointer ${
                    isChecked ? 'bg-blue-50/50 border-blue-300' : 'bg-white border-slate-200 hover:border-slate-300'
                  }">
                    <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="togglePiutangTicketSelect('${r.order_id}')" class="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer" />
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-mono font-semibold text-xs text-slate-800">#${escapeHtml(String(r.order_id).slice(-8))}</span>
                        <span class="font-mono tabular-nums font-semibold text-xs text-rose-600">${formatRupiah(r.total_tagihan)}</span>
                      </div>
                      <div class="text-xs text-slate-600 truncate mt-0.5" title="${escapeHtml(r.rincian_pesanan)}">
                        ${escapeHtml(r.rincian_pesanan)}
                      </div>
                      <div class="text-xs text-slate-400 mt-0.5 flex items-center justify-between">
                        <span>Tgl: ${escapeHtml(r.tanggal)}</span>
                        <span class="text-amber-700 font-medium">Tempo: ${escapeHtml(r.jatuh_tempo || '-')}</span>
                      </div>
                    </div>
                  </label>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="p-3 rounded-[14px] bg-slate-50 border border-slate-200 space-y-3">
              <div class="flex items-center justify-between text-xs">
                <span class="text-slate-700 font-medium">Nominal pelunasan</span>
                <span class="text-xs text-slate-500">Alokasi FIFO nota tertua</span>
              </div>

              <div class="relative">
                <span class="absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-sm text-slate-500">Rp</span>
                <input id="inputPartialPayNominal" type="number" inputmode="numeric" pattern="[0-9]*" min="0" step="1000" value="${piutangState.partialPayAmount || ''}" oninput="onPartialPayAmountInput(this.value)" placeholder="0" class="w-full pl-11 pr-4 py-2.5 rounded-[10px] bg-white border border-slate-300 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:border-blue-500" />
              </div>

              <div class="flex flex-wrap gap-1.5 pt-1">
                <button type="button" onclick="setPartialPayExact(${group.totalDebt})" class="px-2.5 py-1 rounded-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition active:scale-95">
                  Pas (${formatRupiah(group.totalDebt)})
                </button>
                <button type="button" onclick="addPartialPayNominal(10000)" class="px-2 py-1 rounded-[10px] bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono font-medium transition active:scale-95">+10k</button>
                <button type="button" onclick="addPartialPayNominal(20000)" class="px-2 py-1 rounded-[10px] bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono font-medium transition active:scale-95">+20k</button>
                <button type="button" onclick="addPartialPayNominal(50000)" class="px-2 py-1 rounded-[10px] bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono font-medium transition active:scale-95">+50k</button>
                <button type="button" onclick="addPartialPayNominal(100000)" class="px-2 py-1 rounded-[10px] bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-mono font-medium transition active:scale-95">+100k</button>
                <button type="button" onclick="resetPartialPayNominal()" class="px-2 py-1 rounded-[10px] bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-xs font-medium transition active:scale-95">Reset</button>
              </div>

              <div class="p-2.5 rounded-[10px] bg-white border border-slate-200 text-xs flex items-center justify-between">
                <div>
                  <span class="text-slate-500 block text-xs">Dibayar sekarang</span>
                  <strong id="partialPayPreviewText" class="font-mono tabular-nums text-emerald-700 text-sm font-bold">${formatRupiah(piutangState.partialPayAmount || 0)}</strong>
                </div>
                <div id="partialPayRemainingText" class="text-right">
                  ${(piutangState.partialPayAmount || 0) >= group.totalDebt ? `
                    <span class="text-emerald-600 font-semibold">Lunas (Rp 0)</span>
                  ` : `
                    Sisa: <strong class="text-rose-600 font-mono font-semibold">${formatRupiah(Math.max(0, group.totalDebt - (piutangState.partialPayAmount || 0)))}</strong>
                  `}
                </div>
              </div>
            </div>
          `}
        </div>

        <div class="p-3.5 bg-slate-50 border-t border-slate-200 shrink-0 space-y-2.5">
          <div class="flex items-center justify-between gap-3 text-xs">
            <span class="text-slate-600 font-medium">Metode pembayaran</span>
            <div class="inline-flex p-0.5 rounded-[10px] bg-white border border-slate-200">
              <button type="button" onclick="setPiutangSettlementMethod('QRIS')" class="px-3 py-1 rounded-[10px] font-semibold text-xs transition ${
                piutangState.settlementMethod === 'QRIS' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }">
                QRIS
              </button>
              <button type="button" onclick="setPiutangSettlementMethod('Tunai')" class="px-3 py-1 rounded-[10px] font-semibold text-xs transition ${
                piutangState.settlementMethod === 'Tunai' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }">
                Tunai (Laci)
              </button>
            </div>
          </div>

          ${modeAActive ? `
            <button type="button" onclick="executeSelectedNotasSettlement('${String(group.customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" ${selectedCount === 0 ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-[10px] font-semibold text-xs text-white transition active:scale-95 flex items-center justify-center gap-2 ${
              selectedCount > 0 ? 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer' : 'bg-slate-300 cursor-not-allowed'
            }">
              ${uiIcon('printer', 'ic-sm')}
              <span>Lunasi ${selectedCount} nota (${formatRupiah(selectedTotal)}) &amp; cetak</span>
            </button>
          ` : `
            <button type="button" onclick="executePartialNominalSettlement('${String(group.customerName || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;')}')" ${(piutangState.partialPayAmount || 0) <= 0 ? 'disabled' : ''} class="w-full py-2.5 px-4 rounded-[10px] font-semibold text-xs text-white transition active:scale-95 flex items-center justify-center gap-2 ${
              (piutangState.partialPayAmount || 0) > 0 ? 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer' : 'bg-slate-300 cursor-not-allowed'
            }">
              ${uiIcon('printer', 'ic-sm')}
              <span>Simpan cicilan (${formatRupiah(piutangState.partialPayAmount || 0)}) &amp; cetak</span>
            </button>
          `}
        </div>
      `;
    }

    function renderPiutangArsipList() {
      const tbodyArsip = document.getElementById('tbodyPiutangArsip');
      if (!tbodyArsip) return;

      let list = appState.piutangArsip || [];
      const q = String(piutangState.arsipSearchQuery || '').trim().toLowerCase();
      if (q) {
        list = list.filter(p =>
          String(p.nama_pelanggan || '').toLowerCase().includes(q) ||
          String(p.order_id || '').toLowerCase().includes(q) ||
          String(p.tgl_lunas || '').toLowerCase().includes(q) ||
          String(p.rincian_pesanan || '').toLowerCase().includes(q)
        );
      }

      if (list.length === 0) {
        tbodyArsip.innerHTML = `
          <tr>
            <td colspan="6" class="py-10 text-center text-slate-400 text-xs">
              ${q ? 'Tidak ada riwayat pelunasan yang cocok.' : 'Belum ada riwayat pelunasan kasbon.'}
            </td>
          </tr>
        `;
        return;
      }

      tbodyArsip.innerHTML = list.map(p => `
        <tr class="hover:bg-slate-50 transition-colors">
          <td class="py-2.5 px-3 text-slate-600 font-mono whitespace-nowrap">${escapeHtml(p.tgl_lunas || p.tanggal || '-')}</td>
          <td class="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">${escapeHtml(p.nama_pelanggan)}</td>
          <td class="py-2.5 px-3 text-slate-600 max-w-xs truncate" title="${escapeHtml(p.rincian_pesanan)}">
            <span class="font-mono text-slate-500">#${escapeHtml(String(p.order_id).slice(-8))}</span> · ${escapeHtml(p.rincian_pesanan)}
          </td>
          <td class="py-2.5 px-3 font-semibold text-slate-800 text-right whitespace-nowrap font-mono tabular-nums">${formatRupiah(p.total_tagihan)}</td>
          <td class="py-2.5 px-3 text-center whitespace-nowrap">
            <span class="px-2 py-0.5 rounded-full text-xs font-medium ${
              p.metode_pelunasan === 'Tunai' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
            }">${escapeHtml(p.metode_pelunasan || 'QRIS')}</span>
          </td>
          <td class="py-2.5 px-3 text-right whitespace-nowrap">
            <button type="button" onclick="reprintPiutangArsipSlip('${escapeHtml(p.order_id)}')" title="Cetak slip" class="px-2.5 py-1 rounded-[10px] bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium inline-flex items-center gap-1 transition active:scale-95">
              ${uiIcon('printer', 'ic-sm')}<span>Slip</span>
            </button>
          </td>
        </tr>
      `).join('');
    }

    function reprintPiutangArsipSlip(orderId) {
      const rec = (appState.piutangArsip || []).find(p => String(p.order_id) === String(orderId));
      if (!rec) return;
      if (typeof ThermalPrinterEngine !== 'undefined') {
        const slip = {
          orderId: String(rec.order_id),
          timestamp: rec.tgl_lunas || rec.tanggal || getCurrentTimestampStr(),
          location: 'ARSIP KASBON',
          customerName: rec.nama_pelanggan,
          items: [{
            name: rec.rincian_pesanan || 'Pelunasan Kasbon',
            qty: 1,
            price: Number(rec.total_tagihan) || 0
          }],
          totalPrice: Number(rec.total_tagihan) || 0,
          discount: 0,
          paymentMethod: rec.metode_pelunasan || 'QRIS',
          paymentStatus: 'LUNAS',
          note: 'SLIP ARSIP PELUNASAN KASBON'
        };
        ThermalPrinterEngine.autoPrintCashier(slip);
        showToast(`Mencetak ulang slip #${String(rec.order_id).slice(-6)}...`, 'blue');
      }
    }


    /*************************************************************************
     * R. INISIALISASI ENGINE & TIMERS (FASE 3: SLA OVERDUE & DEDICATED MODE)
     *************************************************************************/
    /*************************************************************************
     * SECRET 7-CLICK GREETING ENGINE & TIME-BASED AUTOMATION
     *************************************************************************/
    let logoSecretClickCount = 0;
    let lastLogoSecretClickTime = 0;

    function handleLogoClick(e) {
      if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
      }

      const now = Date.now();
      // Jeda waktu toleran 3.5 detik antar klik agar pengguna tidak perlu terburu-buru
      if (now - lastLogoSecretClickTime > 3500) {
        logoSecretClickCount = 1;
      } else {
        logoSecretClickCount++;
      }
      lastLogoSecretClickTime = now;

      // Petunjuk progress klik halus
      if (logoSecretClickCount === 4) {
        if (typeof showToast === 'function') showToast('✨ 3 klik lagi untuk menu rahasia...', 'blue');
      } else if (logoSecretClickCount === 6) {
        if (typeof showToast === 'function') showToast('✨ 1 klik lagi...', 'blue');
      }

      if (logoSecretClickCount >= 7) {
        logoSecretClickCount = 0;
        openSecretGreetingModal();
        return;
      }

      try {
        if (typeof switchRole === 'function' && currentRole !== 'kasir') {
          switchRole('kasir');
        }
      } catch (err) {
        console.warn('switchRole warning:', err);
      }
    }

    function getDefaultGreetingByTime() {
      const hour = new Date().getHours();
      if (hour >= 4 && hour < 11) {
        return "Good Morning, Tim Captain! ☕";
      } else if (hour >= 11 && hour < 15) {
        return "Good Afternoon, Tim Captain! ☀️";
      } else if (hour >= 15 && hour < 18) {
        return "Good Evening, Tim Captain! 🌇";
      } else {
        return "Good Night, Tim Captain! 🌙";
      }
    }

    function updateHeroGreeting() {
      const heroEl = document.getElementById('heroGreetingTitle');
      if (!heroEl) return;
      const custom = (localStorage.getItem('CAPTAIN_HERO_GREETING') || '').trim();
      const targetText = custom || getDefaultGreetingByTime();
      if (heroEl.textContent.trim() !== targetText) {
        heroEl.textContent = targetText;
      }
    }

    function openSecretGreetingModal() {
      const modal = document.getElementById('modalSecretGreeting');
      const input = document.getElementById('inputSecretGreeting');
      if (!modal || !input) return;

      const currentSaved = (localStorage.getItem('CAPTAIN_HERO_GREETING') || '').trim();
      input.value = currentSaved || (document.getElementById('heroGreetingTitle')?.textContent?.trim() || '');
      modal.classList.remove('hidden');
      if (typeof syncBodyModalScrollLock === 'function') syncBodyModalScrollLock();
      setTimeout(() => {
        input.focus();
        input.select();
      }, 100);
      if (typeof showToast === 'function') {
        showToast('✨ Menu Rahasia: Kustomisasi Kartu Sapaan!', 'blue');
      }
    }

    function closeSecretGreetingModal() {
      const modal = document.getElementById('modalSecretGreeting');
      if (modal) modal.classList.add('hidden');
      if (typeof syncBodyModalScrollLock === 'function') syncBodyModalScrollLock();
    }

    function saveSecretGreeting() {
      const input = document.getElementById('inputSecretGreeting');
      if (!input) return;
      const val = input.value.trim();
      if (val) {
        localStorage.setItem('CAPTAIN_HERO_GREETING', val);
        if (typeof showToast === 'function') showToast('✨ Sapaan kartu kasir berhasil disimpan!', 'emerald');
      } else {
        localStorage.removeItem('CAPTAIN_HERO_GREETING');
        if (typeof showToast === 'function') showToast('🕒 Sapaan dikembalikan ke otomatis waktu.', 'blue');
      }
      updateHeroGreeting();
      closeSecretGreetingModal();
    }

    function resetSecretGreeting() {
      localStorage.removeItem('CAPTAIN_HERO_GREETING');
      updateHeroGreeting();
      closeSecretGreetingModal();
      if (typeof showToast === 'function') showToast('🕒 Sapaan di-reset ke otomatis waktu (Pagi/Siang/Sore/Malam)!', 'blue');
    }

    function updateKanbanElapsedBadges() {
      let tierChanged = false;
      document.querySelectorAll('[data-kanban-elapsed]').forEach(el => {
        const createdMs = Number(el.getAttribute('data-created-ms') || 0);
        if (!createdMs) return;
        const mins = getElapsedMinutes(createdMs);
        const prefix = el.hasAttribute('data-prefix') ? (el.getAttribute('data-prefix') || '') : '';
        const suffix = el.getAttribute('data-suffix') || '';
        const nextText = `${prefix}${mins}${suffix}`;
        if (el.textContent.trim() !== nextText.trim()) {
          el.textContent = nextText;
        }
        if ((suffix === 'm' || suffix === ' mnt lalu') && mins >= 10 && !el.className.includes('bg-rose-')) {
          tierChanged = true;
        }
      });
      if (tierChanged && currentRole === 'kasir') {
        renderCashierKanban();
      }
    }

    function startLiveTickers() {
      let tickerStep = 0;
      updateHeroGreeting();
      setInterval(() => {
        tickerStep++;
        const now = new Date();
        const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const clockEl = document.getElementById('liveClock');
        if (clockEl) clockEl.textContent = `${timeStr} WIB`;
        if (tickerStep % 60 === 0) updateHeroGreeting();

        // FASE 5: Context bar Captain Assistant hanya di-update saat drawer terbuka
        if (typeof CaptainAssistantEngine !== 'undefined' && CaptainAssistantEngine.isOpen) {
          CaptainAssistantEngine.updateContextBar();
        }

        if (currentRole === 'barista') {
          updateKdsLiveTimers();
        }

        // Pemantauan overdue (>10 menit) berjalan global di semua tab selagi aplikasi terbuka
        if (tickerStep % 5 === 0) {
          const nowMs = Date.now();
          appState.orders.forEach(o => {
            if (o.status === 'DIPROSES' && o.createdAtMs && (nowMs - o.createdAtMs) > 600000) {
              if (!o._overdueAlertFired) {
                o._overdueAlertFired = true;
                if (typeof OverdueAlarmEngine !== 'undefined') {
                  OverdueAlarmEngine.trigger(o);
                } else {
                  playNotificationSound('overdue');
                  showToast(`Overdue (>10m): ${o.location} (#${o.orderId}) perlu prioritas.`, 'pink');
                }
              } else if (
                typeof OverdueAlarmEngine !== 'undefined' &&
                audioEnabled &&
                !OverdueAlarmEngine.isRinging &&
                !OverdueAlarmEngine.silencedOrderIds.has(o.orderId)
              ) {
                // Pastikan pesanan >10m yang belum diheningkan tetap memicu alarm (mis. setelah audio dinyalakan kembali)
                OverdueAlarmEngine.trigger(o);
              }
            }
          });
        }
      }, 1000);

      setInterval(() => {
        if (currentRole === 'kasir') updateKanbanElapsedBadges();
      }, 15000);
    }

    /*************************************************************************
     * T. SCREEN WAKE LOCK ENGINE (TABLET ANDROID ANTI-SLEEP)
     *************************************************************************/
    const ScreenWakeLockEngine = {
      sentinel: null,

      async requestWakeLock() {
        if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
        if (this.sentinel && !this.sentinel.released) return;
        try {
          this.sentinel = await navigator.wakeLock.request('screen');
          this.sentinel.addEventListener('release', () => {
            this.sentinel = null;
          });
        } catch (_) {
          // Diabaikan secara aman jika browser memerlukan interaksi pengguna terlebih dahulu
        }
      },

      init() {
        if (!('wakeLock' in navigator)) return;
        this.requestWakeLock();

        // Akuisisi ulang otomatis saat kasir/barista kembali ke tab aplikasi / layar tablet menyala kembali
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            this.requestWakeLock();
            if (typeof ThermalPrinterEngine !== 'undefined' && !ThermalPrinterEngine._manualDisconnect && !ThermalPrinterEngine.bluetoothCharacteristic) {
              ThermalPrinterEngine._reconnectAttempts = 0;
              ThermalPrinterEngine.ensureConnected().catch(() => {});
            }
          }
        });

        // Fallback akuisisi pada sentuhan/klik pertama jika saat load awal tertahan kebijakan browser
        const acquireOnFirstTap = () => {
          if (!this.sentinel || this.sentinel.released) {
            this.requestWakeLock();
          }
        };
        document.addEventListener('touchstart', acquireOnFirstTap, { passive: true, once: true });
        document.addEventListener('click', acquireOnFirstTap, { passive: true, once: true });
      }
    };

    window.onload = async function () {
      ScreenWakeLockEngine.init();
      updateHeroGreeting();
      renderAll();
      startLiveTickers();

      // FASE 3: Inisialisasi BroadcastChannel sinkronisasi instan antartab / layar
      PosSyncBus.init();

      // FASE 2: Inisialisasi IndexedDB Local-First Engine & Outbox Sync Queue
      await PosIDB.init();
      SyncQueue.init();

      // FASE 3: Deteksi parameter mode URL (?mode=radar / ?mode=kds / ?mode=kasir / ?kiosk=1)
      const urlParams = new URLSearchParams(window.location.search);
      const modeParam = (urlParams.get('mode') || urlParams.get('role') || '').toLowerCase();
      const isKiosk = urlParams.get('kiosk') === '1' || urlParams.get('kiosk') === 'true';

      if (modeParam === 'kds' || modeParam === 'barista') {
        switchRole('barista');
        if (isKiosk) {
          document.getElementById('pillNavKasir')?.parentElement?.classList.add('hidden');
        }
      } else if (modeParam === 'radar') {
        switchRole('radar');
        if (isKiosk) {
          document.getElementById('pillNavKasir')?.parentElement?.classList.add('hidden');
        }
      } else if (modeParam === 'kasir' || modeParam === 'cashier') {
        switchRole('kasir');
        if (isKiosk) {
          document.getElementById('pillNavKasir')?.parentElement?.classList.add('hidden');
        }
      }

      // 1. Muat menu ter-cache dari IndexedDB jika ada (simpan status ketersediaan lengkap untuk Kelola Stok)
      const cachedMenu = await PosIDB.getAll('menu');
      if (Array.isArray(cachedMenu) && cachedMenu.length > 0) {
        MENU_CATALOG = cachedMenu.map(m => Object.assign({}, m, { is_available: m.is_available !== false }));
      }

      // 2. Muat orders dari IndexedDB jika tersimpan (urutkan terbaru di atas)
      const idbOrders = await PosIDB.getAll('orders');
      if (Array.isArray(idbOrders) && idbOrders.length > 0) {
        appState.orders = idbOrders.sort((a, b) => (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0));
      }

      // 3. Muat piutang & privileges dari IndexedDB
      const idbPiutang = await PosIDB.getAll('piutang_aktif');
      if (Array.isArray(idbPiutang) && idbPiutang.length > 0) {
        appState.piutangAktif = idbPiutang;
      }
      try {
        const idbArsip = await PosIDB.getAll('piutang_arsip');
        if (Array.isArray(idbArsip) && idbArsip.length > 0) {
          appState.piutangArsip = idbArsip;
        }
        const idbPriv = await PosIDB.getAll('privileges');
        if (Array.isArray(idbPriv) && idbPriv.length > 0) {
          appState.privileges = idbPriv;
        }
      } catch (_) {}

      // 3b. Pulihkan item outbox lokal bila ada order offline belum tersinkron di appState
      if (typeof SyncQueue.recoverPendingFromAppState === 'function') {
        await SyncQueue.recoverPendingFromAppState();
      }

      // 4. Perbarui status antrean & render
      SyncQueue.updateSyncBadge();
      renderAll();

      // FASE 5 (v6.0): CaptainAssistantEngine di-init secara lazy saat drawer dibuka pertama kali

      // FASE 6: Inisialisasi status printer & pulihkan koneksi printer Bluetooth secara silent (jika didukung browser)
      if (typeof ThermalPrinterEngine !== 'undefined') {
        if (typeof ThermalPrinterEngine.init === 'function') {
          ThermalPrinterEngine.init();
        } else if (typeof ThermalPrinterEngine.tryRestorePermittedBluetoothDevice === 'function') {
          ThermalPrinterEngine.tryRestorePermittedBluetoothDevice();
        }

        // Fallback saat sentuhan/ketikan pertama (jika Chrome Android membutuhkan interaksi pengguna setelah halaman dimuat)
        const retryBtOnFirstInteraction = () => {
          if (!ThermalPrinterEngine.bluetoothCharacteristic && !ThermalPrinterEngine._manualDisconnect) {
            ThermalPrinterEngine.tryRestorePermittedBluetoothDevice();
          }
        };
        document.addEventListener('touchstart', retryBtOnFirstInteraction, { passive: true, once: true });
        document.addEventListener('click', retryBtOnFirstInteraction, { passive: true, once: true });
        document.addEventListener('keydown', retryBtOnFirstInteraction, { passive: true, once: true });
      }

      // Pengaman Anti-Reload Tidak Sengaja (BeforeUnload Guard) saat Printer Bluetooth sedang terhubung aktif atau ada keranjang POS belum disimpan
      window.addEventListener('beforeunload', (ev) => {
        if (typeof flushSaveState === 'function') flushSaveState();
        const isBtActive = Boolean(typeof ThermalPrinterEngine !== 'undefined' && ThermalPrinterEngine.bluetoothCharacteristic);
        const hasUnsavedPosCart = Boolean(typeof posState !== 'undefined' && Array.isArray(posState.cart) && posState.cart.length > 0);
        if (isBtActive || hasUnsavedPosCart) {
          ev.preventDefault();
          ev.returnValue = '';
          return '';
        }
      });

      // Kiosk Proteksi: Blokir Pop-up Banner Promosi "Install / Tambah ke Layar Utama" bawaan Chrome
      window.addEventListener('beforeinstallprompt', (ev) => {
        ev.preventDefault();
        window._deferredPwaPrompt = ev;
      });

      // 5. Sinkronkan dengan Google Sheets & proses antrean tertunda jika online
      if (SyncQueue.networkOnline) {
        await SyncQueue.flush();
        fetchOrdersFromSheets(false, true);
      }

      startAdaptivePollLoop();
    };


    /*************************************************************************
     * FITUR FUTURISTIK 1-6: COCKPIT ENGINES (RADAR 2D, CYBER NIGHT, ODOMETER,
     * VOICE ANNOUNCER, SMART PAIRING UPSELL, & GESTURE INTERACTIONS)
     *************************************************************************/

    // =========================================================================
    // FITUR 1: INTERACTIVE RADAR FLOOR MAP (PETA DENAH MEJA 2D REAL-TIME)
    // =========================================================================
    let currentCashierMainView = 'kanban'; // 'kanban' | 'radar'

    function switchCashierMainView(mode) {
      triggerHaptic(15);
      switchRole(mode === 'radar' ? 'radar' : 'kasir');
    }

    // =========================================================================
    // DETAIL PESANAN MEJA (POP-UP RINGKASAN & STATUS) - RADAR PETA MEJA
    // =========================================================================
    let currentTableDetailLoc = null;

    function openTableDetail(loc) {
      currentTableDetailLoc = loc;
      renderTableDetail();
      openModal('modalTableDetail');
    }

    function renderTableDetail() {
      const loc = currentTableDetailLoc;
      const modal = document.getElementById('modalTableDetail');
      if (!loc || !modal) return;

      const orders = (appState.orders || [])
        .filter(o => isOrderTableActive(o, loc))
        .sort((a, b) => (Number(a.createdAtMs) || 0) - (Number(b.createdAtMs) || 0));

      if (orders.length === 0) {
        // Meja sudah kosong (mis. baru dikosongkan): tutup pop-up
        closeModal('modalTableDetail');
        currentTableDetailLoc = null;
        return;
      }

      const statusMeta = {
        'MENUNGGU KONFIRMASI': { label: 'Menunggu konfirmasi', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
        'DIPROSES': { label: 'Sedang diracik', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
        'SIAP SAJI': { label: 'Siap diantar', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
        'SELESAI': { label: 'Sudah diantar', cls: 'bg-slate-100 text-slate-700 border-slate-200' }
      };

      const oldestMs = Math.min(...orders.map(o => Number(o.createdAtMs) || Date.now()));
      const mins = getElapsedMinutes(oldestMs);
      const dwell = mins >= 60 ? Math.floor(mins / 60) + 'j ' + (mins % 60) + 'm' : mins + 'm';
      const total = orders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
      const hasOpenTab = orders.some(o => o.paymentStatus === 'OPEN TAB');
      const hasPendingWeb = orders.some(o => o.status === 'MENUNGGU KONFIRMASI');

      document.getElementById('tableDetailTitle').textContent = loc;
      document.getElementById('tableDetailCustomer').textContent = orders[0].customerName || 'Tamu';
      document.getElementById('tableDetailDwell').textContent = 'Duduk ' + dwell;
      document.getElementById('tableDetailTicketCount').textContent = orders.length + ' tiket';
      document.getElementById('tableDetailTotal').textContent = formatRupiah(total);

      document.getElementById('tableDetailBody').innerHTML = orders.map((o, idx) => {
        const st = statusMeta[o.status] || { label: escapeHtml(o.status || '-'), cls: 'bg-slate-100 text-slate-700 border-slate-200' };
        const isPaid = o.paymentStatus === 'LUNAS';
        const payCls = isPaid ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200';
        const payLabel = isPaid ? 'Lunas' + (o.paymentMethod ? ' · ' + escapeHtml(o.paymentMethod) : '') : escapeHtml(o.paymentStatus || 'Belum bayar');
        const items = Array.isArray(o.items) ? o.items : [];
        return `
          <div class="rounded-[14px] bg-white border border-slate-200 p-3 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono font-semibold text-xs text-slate-700">#${escapeHtml(o.orderId)} <span class="text-slate-400 font-normal">· Ronde ${idx + 1}</span></span>
              <span class="font-mono text-xs text-slate-400">${escapeHtml(String(o.timestamp || ''))}</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <span class="px-2 py-0.5 rounded-full border text-xs font-medium ${st.cls}">${st.label}</span>
              <span class="px-2 py-0.5 rounded-full border text-xs font-medium ${payCls}">${payLabel}</span>
            </div>
            <div class="space-y-1.5 pt-1 border-t border-slate-100 text-xs">
              ${items.length ? items.map(it => `
                <div>
                  <div class="flex items-start justify-between gap-2">
                    <span class="font-medium text-slate-800 min-w-0 break-words">${escapeHtml(it.qty)}x ${escapeHtml(it.name)}</span>
                    <span class="font-mono tabular-nums text-slate-700 shrink-0">${formatRupiah((Number(it.price) || 0) * (Number(it.qty) || 1))}</span>
                  </div>
                  ${it.options ? `<div class="text-xs text-slate-500 pl-3">${escapeHtml(it.options)}</div>` : ''}
                  ${it.note ? `<div class="text-xs text-amber-700 pl-3">${escapeHtml(it.note)}</div>` : ''}
                </div>`).join('') : '<div class="text-slate-400">Rincian item tidak tersedia</div>'}
            </div>
            <div class="flex items-center justify-between pt-1.5 border-t border-slate-100 text-xs">
              <span class="text-slate-500">Subtotal tiket</span>
              <span class="font-mono tabular-nums font-semibold text-slate-900">${formatRupiah(Number(o.totalPrice) || 0)}</span>
            </div>
          </div>`;
      }).join('');

      const safeLoc = String(loc).replace(/'/g, "\\'");
      const addBtn = document.getElementById('btnTableDetailAdd');
      const payBtn = document.getElementById('btnTableDetailPay');
      addBtn.onclick = () => { closeModal('modalTableDetail'); openPosModal(loc, orders[0].customerName || ''); };
      const isEnjoying = orders.every(o => o.status === 'SELESAI' && (o.paymentStatus === 'LUNAS' || o.paymentStatus === 'KASBON'));
      const clearBtn = document.getElementById('btnTableDetailClear');
      if (clearBtn) {
        clearBtn.classList.toggle('hidden', !isEnjoying);
        clearBtn.onclick = () => {
          closeModal('modalTableDetail');
          confirmClearTable(loc, orders[0].customerName || 'Tamu', dwell);
        };
      }
      if (hasOpenTab) {
        payBtn.classList.remove('hidden');
        payBtn.innerHTML = `${uiIcon('card', 'ic-sm')}<span>Bayar</span>`;
        payBtn.onclick = () => { closeModal('modalTableDetail'); openCheckoutTabModal(loc); };
      } else if (hasPendingWeb) {
        payBtn.classList.remove('hidden');
        payBtn.innerHTML = `${uiIcon('globe', 'ic-sm')}<span>Proses pesanan web</span>`;
        payBtn.onclick = () => { closeModal('modalTableDetail'); switchRole('kasir'); };
      } else {
        payBtn.classList.add('hidden');
      }
    }

    function renderRadarFloorMap() {
      const container = document.getElementById('radarFloorMapGrid');
      if (!container) return;

      const cleanZoneTitle = (raw) => String(raw || 'Area Utama')
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
        .replace(/\s+/g, ' ')
        .trim() || 'Area Utama';

      const zoneMap = new Map();
      (TABLE_CONFIG_LIST && TABLE_CONFIG_LIST.length ? TABLE_CONFIG_LIST : DEFAULT_TABLE_CONFIG).forEach(item => {
        const zName = cleanZoneTitle(item.zone);
        if (!zoneMap.has(zName)) {
          zoneMap.set(zName, { title: zName, locations: [] });
        }
        zoneMap.get(zName).locations.push(item.name);
      });
      const zones = Array.from(zoneMap.values());

      const buildNodeHtml = (loc) => {
        const activeOrders = (appState.orders || []).filter(o => isOrderTableActive(o, loc));

    const RADAR_SVG_PATHS = {
      billiard: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2"/><circle cx="15" cy="10" r="1.4"/><circle cx="15" cy="14" r="1.4"/>',
      bar: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8z"/><line x1="6" y1="2" x2="6" y2="5"/><line x1="10" y1="2" x2="10" y2="5"/><line x1="14" y1="2" x2="14" y2="5"/>',
      takeaway: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
      meja: '<rect x="3" y="8" width="18" height="3.5" rx="1"/><path d="M6 11.5V19"/><path d="M18 11.5V19"/>'
    };

    function renderRadarTableIcon(tType, opts = {}) {
      const upper = String(tType || 'MEJA').toUpperCase();
      const kind = upper === 'BILLIARD' ? 'billiard' : (upper === 'BAR' ? 'bar' : (upper === 'TAKEAWAY' ? 'takeaway' : 'meja'));
      let bg = '#f1f5f9', fg = '#64748b';
      if (opts.isOverdue) { bg = '#fee2e2'; fg = '#dc2626'; }
      else if (opts.hasOpenTab) { bg = '#fef3c7'; fg = '#d97706'; }
      else if (opts.hasPending) { bg = '#dbeafe'; fg = '#2563eb'; }
      else if (!opts.free) { bg = '#dcfce7'; fg = '#059669'; }
      return `<span class="radar-svg-badge" style="background:${bg};color:${fg}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RADAR_SVG_PATHS[kind]}</svg></span>`;
    }

        const isTakeaway = isTakeawayLocation(loc);
        const displayLocLabel = isTakeaway ? 'Bungkus' : loc;

        if (activeOrders.length === 0) {
          const safeLoc = String(loc).replace(/'/g, "\\'");
          const cfg = TABLE_CONFIG_LIST.find(t => t.name === loc);
          const tType = cfg ? cfg.type : (isTakeaway ? 'TAKEAWAY' : (String(loc).toLowerCase().includes('bar') ? 'BAR' : 'MEJA'));
          const icon = renderRadarTableIcon(tType, { free: true });
          return `
            <div onclick="openPosModal('${safeLoc}', '')" title="${isTakeaway ? 'Pesanan bawa pulang (Takeaway)' : escapeHtml(loc) + ' — ketuk untuk tambah pesanan'}" class="group cursor-pointer p-3 rounded-[14px] border border-dashed border-slate-300 hover:border-blue-500 bg-white hover:bg-blue-50/40 transition-all active:scale-95 flex flex-col items-center justify-center gap-2 min-h-[84px]">
              ${icon}
              <span class="font-semibold text-xs sm:text-sm text-slate-700 group-hover:text-blue-700 text-center">${escapeHtml(displayLocLabel)}</span>
            </div>
          `;
        }

        const hasReady = activeOrders.some(o => o.status === 'SIAP SAJI');
        const hasPendingWeb = activeOrders.some(o => o.status === 'MENUNGGU KONFIRMASI');
        const hasProcessing = activeOrders.some(o => o.status === 'DIPROSES');
        const openTabOrders = activeOrders.filter(o => o.paymentStatus === 'OPEN TAB');
        const hasOpenTab = openTabOrders.length > 0;
        const hasRush = activeOrders.some(o => o.isRushPriority);

        // Status Tamu Menikmati: Semua pesanan meja sudah diantar (SELESAI) & sudah LUNAS/KASBON, tamu masih duduk
        const hasKasbonOrder = activeOrders.some(o => o.paymentStatus === 'KASBON');
        const isDineInEnjoying = activeOrders.length > 0 &&
          !hasPendingWeb && !hasProcessing && !hasReady && !hasOpenTab &&
          activeOrders.every(o => o.status === 'SELESAI' && (o.paymentStatus === 'LUNAS' || o.paymentStatus === 'KASBON'));

        // Hitung Timer Durasi Okupansi (fokus pada Open Tab bila ada) dan Overdue khusus antrean DIPROSES
        const timerPool = hasOpenTab ? openTabOrders : activeOrders;
        const oldestMs = Math.min(...timerPool.map(o => Number(o.createdAtMs) || Date.now()));
        const elapsedMins = getElapsedMinutes(oldestMs);
        const processingOrders = activeOrders.filter(o => o.status === 'DIPROSES');
        const procOldestMs = processingOrders.length ? Math.min(...processingOrders.map(o => Number(o.createdAtMs) || Date.now())) : Date.now();
        const procMins = processingOrders.length ? getElapsedMinutes(procOldestMs) : 0;
        const isOverdue = hasProcessing && procMins >= 10;

        let dwellText = elapsedMins + 'm';
        if (elapsedMins >= 60) {
          const h = Math.floor(elapsedMins / 60);
          const m = elapsedMins % 60;
          dwellText = h + 'j ' + m + 'm';
        }

        // Warna badge timer berdasarkan durasi nongkrong
        let timerBadgeClass = 'bg-slate-100 text-slate-600';
        if (elapsedMins >= 30 && elapsedMins < 60) {
          timerBadgeClass = 'bg-amber-50 text-amber-800';
        } else if (elapsedMins >= 60 && elapsedMins < 90) {
          timerBadgeClass = 'bg-blue-50 text-blue-700';
        } else if (elapsedMins >= 90) {
          timerBadgeClass = 'bg-rose-50 text-rose-700 font-semibold';
        }

        const totalBill = hasOpenTab
          ? openTabOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0)
          : activeOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
        const displayNamePool = hasOpenTab ? openTabOrders : activeOrders;
        const customerName = [...new Set(displayNamePool.map(o => String(o.customerName || 'Tamu').trim()).filter(Boolean))].join(', ') || 'Tamu';
        const safeLoc = String(loc).replace(/'/g, "\\'");
        const safeCust = String(customerName).replace(/'/g, "\\'");
        const safeDwell = String(dwellText).replace(/'/g, "\\'");

        let borderClass = 'border-amber-400 bg-white';
        let pulseClass = '';
        let badgeHtml = `<span class="whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">Open tab (${openTabOrders.length})</span>`;

        if (isOverdue) {
          borderClass = 'border-rose-500 bg-rose-50/30';
          pulseClass = 'radar-pulse-rose';
          badgeHtml = `<span class="whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-600 text-white">Overdue ${procMins}m</span>`;
        } else if (hasReady) {
          borderClass = 'border-emerald-500 bg-emerald-50/30';
          pulseClass = 'radar-pulse-emerald';
          badgeHtml = `<span class="whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-600 text-white">Siap antar</span>`;
        } else if (hasPendingWeb) {
          borderClass = 'border-rose-400 bg-rose-50/20';
          pulseClass = 'radar-pulse-rose';
          badgeHtml = `<span class="whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-600 text-white">Web masuk</span>`;
        } else if (hasProcessing) {
          borderClass = 'border-blue-500 bg-blue-50/20';
          pulseClass = 'radar-pulse-cyan';
          badgeHtml = `<span class="whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-600 text-white">Diracik ${procMins}m</span>`;
        } else if (isDineInEnjoying) {
          borderClass = hasKasbonOrder ? 'border-purple-400 bg-white' : 'border-slate-300 bg-white';
          pulseClass = '';
          badgeHtml = hasKasbonOrder
            ? `<span class="whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">Kasbon</span>`
            : `<span class="whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">Terisi</span>`;
        }

        const primaryReadyOrder = activeOrders.find(o => o.status === 'SIAP SAJI');
        const cfgOcc = TABLE_CONFIG_LIST.find(t => t.name === loc);
        const tTypeOcc = cfgOcc ? cfgOcc.type : (isTakeaway ? 'TAKEAWAY' : (String(loc).toLowerCase().includes('bar') ? 'BAR' : 'MEJA'));
        const occIcon = renderRadarTableIcon(tTypeOcc, { isOverdue, hasOpenTab, hasPending: hasPendingWeb });

        return `
          <div class="p-3 rounded-[14px] border-2 ${borderClass} ${pulseClass} ${hasRush ? 'card-rush-priority' : ''} flex flex-col justify-between min-h-[104px] transition-all">
            <div onclick="openTableDetail('${safeLoc}')" class="cursor-pointer space-y-1" title="Lihat detail pesanan">
              <div class="flex items-center justify-between gap-1">
                <span class="font-semibold text-xs sm:text-sm text-slate-900 inline-flex items-center gap-1 truncate">${occIcon}${escapeHtml(displayLocLabel)}</span>
                ${badgeHtml}
              </div>
              <div class="font-medium text-xs text-slate-700 truncate" title="${escapeHtml(customerName)}">${escapeHtml(customerName)}</div>
              <div class="flex items-center justify-between pt-0.5">
                <span class="font-mono tabular-nums font-bold text-xs text-slate-900">${formatRupiah(totalBill)}</span>
                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-mono ${timerBadgeClass}" title="Durasi duduk">
                  ${uiIcon('clock', 'ic-sm')}<span>${dwellText}</span>
                </span>
              </div>
            </div>

            <div class="flex items-center gap-1.5 mt-2 pt-1.5 border-t border-slate-100">
              <button type="button" onclick="openTableDetail('${safeLoc}')" class="flex-1 py-1 px-2 rounded-[10px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition active:scale-95 flex items-center justify-center gap-1" title="Lihat ringkasan meja">
                <span>Detail</span>
              </button>
              ${hasOpenTab ? `
                <button type="button" onclick="openCheckoutTabModal('${safeLoc}')" class="flex-1 py-1 px-2 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition active:scale-95 flex items-center justify-center gap-1">
                  <span>Bayar</span>
                </button>
              ` : primaryReadyOrder ? `
                <button type="button" onclick="updateProductionStatus('${escapeHtml(primaryReadyOrder.orderId)}', 'SELESAI')" class="flex-1 py-1 px-2 rounded-[10px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition active:scale-95 flex items-center justify-center gap-1">
                  <span>Antar</span>
                </button>
              ` : isDineInEnjoying ? `
                <button type="button" onclick="confirmClearTable('${safeLoc}', '${safeCust}', '${safeDwell}')" class="flex-1 py-1 px-2 rounded-[10px] bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition active:scale-95 flex items-center justify-center gap-1" title="Kosongkan meja">
                  <span>Kosong</span>
                </button>
              ` : ''}
            </div>
          </div>
        `;
      };

      const radarSig = zones.map(z => z.title + ':' + z.locations.map(loc => {
        const ao = (appState.orders || []).filter(o => isOrderTableActive(o, loc));
        if (!ao.length) return loc + '=0';
        return loc + '=' + ao.map(o => `${o.orderId}@${o.status}@${o.paymentStatus}@${o.isRushPriority?1:0}@${getElapsedMinutes(o.createdAtMs)}`).join(',');
      }).join(';')).join('|');

      DomPatcher.patchHtmlIfChanged(container, radarSig, () => zones.map(z => {
        const physicalLocs = z.locations.filter(l => !isTakeawayLocation(l));
        const occCount = physicalLocs.filter(l => (appState.orders || []).some(o => isOrderTableActive(o, l))).length;
        return `
        <div class="space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="font-semibold text-sm text-slate-900">${escapeHtml(z.title)}</h3>
            <span class="text-xs font-mono text-slate-500">${occCount}/${physicalLocs.length} terisi</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 xl:grid-cols-7 gap-3">
            ${z.locations.map(buildNodeHtml).join('')}
          </div>
        </div>`;
      }).join(''));
    }

    // Timer detak jantung Radar Peta Meja setiap 15 detik agar menit timer selalu berjalan real-time
    setInterval(() => {
      if (typeof currentRole !== 'undefined' && currentRole === 'radar') {
        renderRadarFloorMap();
      }
      const dm = document.getElementById('modalTableDetail');
      if (dm && !dm.classList.contains('hidden') && currentTableDetailLoc) renderTableDetail();
    }, 15000);
    // =========================================================================
    // FITUR 2: CIRCADIAN AMBIENT UI & CYBER NIGHT COCKPIT MODE
    // =========================================================================
    const ThemeCockpitEngine = {
      STORAGE_KEY: 'CAPTAIN_CYBER_DARK_MODE',
      isDark: false,

      init() {
        try {
          const saved = localStorage.getItem(this.STORAGE_KEY);
          if (saved === '1') {
            this.applyMode(true, false);
          } else {
            this.applyMode(false, false);
          }
        } catch (e) {}
        this.updateCircadianBadge();
        setInterval(() => this.updateCircadianBadge(), 60000);
      },

      toggleCyberDarkMode() {
        triggerHaptic(20);
        this.applyMode(!this.isDark, true);
      },

      syncSettingsUI() {
        const iconEl = document.getElementById('themeToggleIcon');
        const labelEl = document.getElementById('themeToggleLabel');
        const badgeEl = document.getElementById('themeToggleBadge');
        if (iconEl) iconEl.innerHTML = this.isDark ? uiIcon('sun') : uiIcon('moon');
        if (labelEl) labelEl.textContent = this.isDark ? 'Mode gelap aktif' : 'Mode terang aktif';
        if (badgeEl) {
          badgeEl.textContent = this.isDark ? 'Gelap' : 'Terang';
          badgeEl.className = this.isDark
            ? 'px-2 py-0.5 rounded-full text-xs font-medium bg-blue-600 text-white shrink-0'
            : 'px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 shrink-0';
        }
      },

      applyMode(enableDark, notify = true) {
        this.isDark = Boolean(enableDark);
        if (this.isDark) {
          document.body.classList.add('cyber-dark-mode');
        } else {
          document.body.classList.remove('cyber-dark-mode');
        }
        this.syncSettingsUI();
        try {
          localStorage.setItem(this.STORAGE_KEY, this.isDark ? '1' : '0');
        } catch (e) {}
        if (notify) {
          showToast(
            this.isDark
              ? 'Mode gelap diaktifkan.'
              : 'Mode terang diaktifkan.',
            'navy'
          );
        }
      },

      updateCircadianBadge() {
        const badge = document.getElementById('circadianModeBadge');
        if (!badge) return;
        const hour = new Date().getHours();
        if (hour >= 5 && hour < 11) {
          badge.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200';
          badge.textContent = 'Shift pagi';
        } else if (hour >= 11 && hour < 15) {
          badge.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200';
          badge.textContent = 'Shift siang';
        } else if (hour >= 15 && hour < 18) {
          badge.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200';
          badge.textContent = 'Shift sore';
        } else {
          badge.className = 'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-100 border border-slate-700';
          badge.textContent = 'Shift malam';
        }
      }
    };

    // =========================================================================
    // FITUR 3: FLUID ODOMETER NUMBER TICKER (ANIMASI ANGKA OMZET & KAS)
    // =========================================================================
    const _odometerPrevValues = {};
    const _odometerRafIds = {};

    function animateMoneyElement(elementId, targetNumericValue) {
      const el = document.getElementById(elementId);
      if (!el) return;
      const target = Number(targetNumericValue) || 0;
      const prev = _odometerPrevValues.hasOwnProperty(elementId) ? _odometerPrevValues[elementId] : target;

      if (typeof window !== 'undefined' && window.__CAPTAIN_LITE_MODE__) {
        _odometerPrevValues[elementId] = target;
        el.textContent = formatRupiah(target);
        return;
      }

      if (prev === target) {
        el.textContent = formatRupiah(target);
        return;
      }

      _odometerPrevValues[elementId] = target;
      if (_odometerRafIds[elementId]) {
        cancelAnimationFrame(_odometerRafIds[elementId]);
      }

      el.classList.remove('odometer-bump');
      void el.offsetWidth;
      el.classList.add('odometer-bump');

      const durationMs = 380;
      const startTime = performance.now();

      const step = (now) => {
        const progress = Math.min(1, (now - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3); // Cubic ease-out
        const currentVal = Math.round(prev + (target - prev) * eased);
        el.textContent = formatRupiah(currentVal);
        if (progress < 1) {
          _odometerRafIds[elementId] = requestAnimationFrame(step);
        } else {
          el.textContent = formatRupiah(target);
        }
      };

      _odometerRafIds[elementId] = requestAnimationFrame(step);
    }


    // =========================================================================
    // FITUR 5: SMART PAIRING & "1-TAP UPSELL" ENGINE DI MODAL POS
    // =========================================================================
    function renderPosSmartUpsell() {
      const bar = document.getElementById('posSmartUpsellBar');
      if (!bar) return;

      const cart = posState.cart || [];
      if (cart.length === 0 || !Array.isArray(MENU_CATALOG) || MENU_CATALOG.length === 0) {
        bar.classList.add('hidden');
        bar.innerHTML = '';
        return;
      }

      const inCartIds = new Set(cart.map(c => String(c.id)));
      const cartCatalogItems = cart.map(c => MENU_CATALOG.find(m => String(m.id) === String(c.id))).filter(Boolean);

      const hasDrink = cartCatalogItems.some(m => m.mainTab === 'minuman' || !/makanan|snack|roti|mie|nasi|tahu/i.test(m.category || ''));
      const hasFood = cartCatalogItems.some(m => m.mainTab === 'makanan' || /makanan|snack|roti|mie|nasi|tahu|manis/i.test(m.category || '') || /fries|cireng|toast|roti|pisang|tahu|mie/i.test(m.name || ''));

      let candidatePool = MENU_CATALOG.filter(m => m.is_available !== false && !inCartIds.has(String(m.id)));
      let pairingReason = 'Rekomendasi pendamping';

      if (hasDrink && !hasFood) {
        pairingReason = 'Tambahkan camilan';
        const foodPool = candidatePool.filter(m =>
          m.mainTab === 'makanan' ||
          /snack|manis|tahu|makanan/i.test(m.category || '') ||
          /kentang|fries|cireng|roti|pisang|tahu|dimsum|sosis|mie/i.test(m.name || '')
        );
        if (foodPool.length > 0) candidatePool = foodPool;
      } else if (hasFood && !hasDrink) {
        pairingReason = 'Tambahkan minuman';
        const drinkPool = candidatePool.filter(m =>
          m.mainTab === 'minuman' ||
          /kopi|bc|milk|tea|segar/i.test(m.category || '')
        );
        if (drinkPool.length > 0) candidatePool = drinkPool;
      } else {
        pairingReason = 'Menu pendamping';
      }

      // Utamakan item yang punya badge Best Seller / Favorit
      candidatePool.sort((a, b) => {
        const aBest = a.badge ? 1 : 0;
        const bBest = b.badge ? 1 : 0;
        return bBest - aBest;
      });

      const picks = candidatePool.slice(0, 3);
      if (picks.length === 0) {
        bar.classList.add('hidden');
        return;
      }

      bar.classList.remove('hidden');
      bar.innerHTML = `
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <span class="text-xs font-semibold text-slate-700">${pairingReason}</span>
          <span class="text-xs text-slate-400">Tambah cepat</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          ${picks.map(item => {
            const safeId = String(item.id).replace(/'/g, "\\'");
            return `
              <button type="button" onclick="addMenuToPosCart('${safeId}')" class="px-2.5 py-1.5 rounded-[10px] bg-white hover:bg-blue-600 text-slate-800 hover:text-white border border-slate-200 transition active:scale-95 flex items-center justify-between gap-1.5 text-left group">
                <div class="min-w-0">
                  <div class="font-medium text-xs truncate">${escapeHtml(item.name)}</div>
                  <div class="font-mono text-xs text-blue-600 group-hover:text-blue-100 font-semibold">+ ${formatRupiah(item.price)}</div>
                </div>
                <span class="w-5 h-5 rounded-md bg-slate-100 group-hover:bg-white/20 text-slate-700 group-hover:text-white font-mono font-bold text-xs flex items-center justify-center shrink-0">+</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    // =========================================================================
    // FITUR 6: GESTURE INTERACTIONS (HOLD-TO-RUSH, DOUBLE-TAP CHECK ALL, SWIPE)
    // =========================================================================
    function toggleOrderRushPriority(orderId) {
      const order = appState.orders.find(o => String(o.orderId) === String(orderId));
      if (!order) return;
      order.isRushPriority = !order.isRushPriority;
      order.lastModifiedAtMs = Date.now();
      saveState();
      renderAll();

      if (order.isRushPriority) {
        playNotificationSound('rush');
        showToast(`Tiket #${order.orderId} (${order.location}) dinaikkan ke prioritas Rush.`, 'pink');
        if (typeof VoiceAnnouncerEngine !== 'undefined') {
          VoiceAnnouncerEngine.speak(`Perhatian Barista, pesanan prioritas untuk ${order.location}, atas nama ${order.customerName}.`);
        }
      } else {
        triggerHaptic(15);
        showToast(`Prioritas Rush untuk tiket #${order.orderId} dinonaktifkan.`, 'navy');
      }
    }

    function checkAllOrderItems(orderId) {
      if (kdsViewOnly && currentRole === 'barista') return;
      const order = appState.orders.find(o => String(o.orderId) === String(orderId));
      if (!order || !Array.isArray(order.items)) return;

      const nowMs = Date.now();
      order.items.forEach(it => {
        it.done = true;
        it.doneAtMs = nowMs;
      });
      order.syncStatus = 'pending';
      order.lastModifiedAtMs = nowMs;

      playNotificationSound('ready');
      saveState();
      renderAll();
      showToast(`Semua item pada tiket #${order.orderId} ditandai selesai.`, 'emerald');

      if (typeof PosIDB !== 'undefined' && PosIDB.db) {
        PosIDB.put('orders', order);
      }
      sendActionToSheets({
        action: 'UPDATE_STATUS',
        orderId: orderId,
        newStatus: order.status,
        items_json: JSON.stringify(order.items)
      });
    }

    const GestureEngine = {
      holdTimer: null,
      activeOrderId: null,
      nextStatusTarget: null,
      startX: 0,
      startY: 0,
      currentCardEl: null,
      gestureTriggered: false,

      onPointerDown(ev, orderId, nextStatus) {
        // Abaikan jika user menekan tombol atau input di dalam kartu
        if (ev.target && ev.target.closest('button, input, select, a')) return;
        this.clearHold();
        this.activeOrderId = orderId;
        this.nextStatusTarget = nextStatus;
        this.startX = ev.clientX || 0;
        this.startY = ev.clientY || 0;
        this.currentCardEl = ev.currentTarget;
        this.gestureTriggered = false;

        // Long-Press 680ms -> Toggle Rush / VIP Priority
        this.holdTimer = setTimeout(() => {
          this.gestureTriggered = true;
          if (this.currentCardEl) {
            this.currentCardEl.style.transform = '';
          }
          toggleOrderRushPriority(orderId);
        }, 680);
      },

      onPointerMove(ev) {
        if (!this.activeOrderId || !this.currentCardEl) return;
        const dx = (ev.clientX || 0) - this.startX;
        const dy = Math.abs((ev.clientY || 0) - this.startY);

        if (Math.abs(dx) > 12 || dy > 12) {
          this.clearHold();
        }

        // Visual feedback saat swipe kanan untuk menyelesaikan status
        if (dx > 20 && dy < 45 && !(kdsViewOnly && currentRole === 'barista')) {
          const clampedX = Math.min(110, dx);
          this.currentCardEl.style.transform = `translateX(${clampedX}px)`;
          this.currentCardEl.style.opacity = String(Math.max(0.65, 1 - clampedX / 260));
        }
      },

      onPointerUp(ev) {
        this.clearHold();
        if (!this.activeOrderId || !this.currentCardEl) return;

        const dx = (ev.clientX || 0) - this.startX;
        const dy = Math.abs((ev.clientY || 0) - this.startY);
        const card = this.currentCardEl;
        const oid = this.activeOrderId;
        const nextSt = this.nextStatusTarget;

        card.style.transform = '';
        card.style.opacity = '';
        this.activeOrderId = null;
        this.currentCardEl = null;

        // Jika swipe ke kanan >= 95px, langsung naikkan status produksi (DIPROSES -> SIAP SAJI atau SIAP SAJI -> SELESAI)
        if (!this.gestureTriggered && dx >= 95 && dy < 55 && nextSt && !(kdsViewOnly && currentRole === 'barista')) {
          updateProductionStatus(oid, nextSt);
        }
      },

      onPointerCancel() {
        this.clearHold();
        if (this.currentCardEl) {
          this.currentCardEl.style.transform = '';
          this.currentCardEl.style.opacity = '';
        }
        this.activeOrderId = null;
        this.currentCardEl = null;
      },

      clearHold() {
        if (this.holdTimer) {
          clearTimeout(this.holdTimer);
          this.holdTimer = null;
        }
      }
    };

    // Inisialisasi mesin futuristik & PWA Offline Service Worker saat DOM siap
    window.addEventListener('DOMContentLoaded', () => {
      if (typeof initCanaryChannelUI === 'function') initCanaryChannelUI();
      if (typeof DeviceTierEngine !== 'undefined') DeviceTierEngine.init();
      if (typeof VisionAccessibilityEngine !== 'undefined') VisionAccessibilityEngine.init();
      ThemeCockpitEngine.init();
      if (typeof VoiceAnnouncerEngine !== 'undefined' && typeof VoiceAnnouncerEngine.restorePrefUI === 'function') {
        VoiceAnnouncerEngine.restorePrefUI();
      }

      // Registrasi PWA Service Worker (Pengunci Offline Tablet Android)
      if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
          if (navigator.onLine && typeof reg.update === 'function') reg.update().catch(() => {});
        }).catch(err => {
          console.warn('Registrasi PWA Service Worker dilewati:', err);
        });
      }
    });