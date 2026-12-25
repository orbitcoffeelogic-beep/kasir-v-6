    /*************************************************************************
     * Q. CAPTAIN ASSISTANT: 2 MODE (OPERASIONAL & PENGEMBANGAN) (FASE 5)
     *************************************************************************/
    const CaptainAssistantEngine = {
      _initialized: false,
      isOpen: false,
      currentMode: localStorage.getItem('CAPTAIN_ASSISTANT_MODE') || 'operasional',
      historyOperasional: [],
      historyPengembangan: [],

      async fetchSupportedGeminiModels(key) {
        const geminiKey = key || (localStorage.getItem('CAPTAIN_GEMINI_KEY') || '').trim().replace(/['"\s]/g, '');
        if (!geminiKey) return [];

        const preferredOrder = [
          'gemini-2.5-flash',
          'gemini-2.0-flash',
          'gemini-2.5-flash-lite',
          'gemini-2.0-flash-lite',
          'gemini-1.5-flash',
          'gemini-2.5-pro',
          'gemini-2.0-flash-001',
          'gemini-1.5-flash-8b',
          'gemini-1.5-pro'
        ];

        try {
          const ctrl = new AbortController();
          const tid = setTimeout(() => ctrl.abort(), 6000);
          const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(geminiKey)}`, {
            method: 'GET',
            signal: ctrl.signal
          });
          clearTimeout(tid);

          if (resp.ok) {
            const data = await resp.json();
            const rawList = Array.isArray(data.models) ? data.models : [];
            const valid = rawList
              .filter(m =>
                Array.isArray(m.supportedGenerationMethods) &&
                m.supportedGenerationMethods.includes('generateContent') &&
                !/embedding|imagen|veo|aqa|tts|audio|learnlm/i.test(m.name || '')
              )
              .map(m => (m.name || '').replace(/^models\//, ''))
              .filter(Boolean);

            if (valid.length > 0) {
              valid.sort((a, b) => {
                let idxA = preferredOrder.indexOf(a);
                let idxB = preferredOrder.indexOf(b);
                if (idxA === -1) idxA = 999;
                if (idxB === -1) idxB = 999;
                return idxA - idxB;
              });
              localStorage.setItem('CAPTAIN_GEMINI_DISCOVERED_MODELS', JSON.stringify(valid));
              return valid;
            }
          } else {
            const err = await resp.json().catch(() => ({}));
            throw new Error(err?.error?.message || `Kode HTTP ${resp.status}`);
          }
        } catch (e) {
          console.warn('Gagal fetch models dari Google API:', e);
          try {
            const cached = JSON.parse(localStorage.getItem('CAPTAIN_GEMINI_DISCOVERED_MODELS') || '[]');
            if (Array.isArray(cached) && cached.length > 0) return cached;
          } catch (_) {}
          return preferredOrder;
        }
        return preferredOrder;
      },

      ensureInitialized() {
        if (this._initialized) return;
        this._initialized = true;
        this.loadLocalChat();
        this.updateContextBar();
        this.switchMode(this.currentMode, true);
      },

      init() {
        this.ensureInitialized();
      },

      loadLocalChat() {
        try {
          const rawOpr = localStorage.getItem('CAPTAIN_CHAT_OPR');
          if (rawOpr) this.historyOperasional = JSON.parse(rawOpr) || [];
          const rawDev = localStorage.getItem('CAPTAIN_CHAT_DEV');
          if (rawDev) this.historyPengembangan = JSON.parse(rawDev) || [];
        } catch (e) {
          console.warn('Gagal membaca chat log dari storage:', e);
        }
      },

      saveLocalChat() {
        try {
          // Batasi maksimal 60 riwayat pesan per mode agar memori lokal tetap sangat ringan (<50KB)
          if (this.historyOperasional.length > 60) this.historyOperasional = this.historyOperasional.slice(-60);
          if (this.historyPengembangan.length > 60) this.historyPengembangan = this.historyPengembangan.slice(-60);
          localStorage.setItem('CAPTAIN_CHAT_OPR', JSON.stringify(this.historyOperasional));
          localStorage.setItem('CAPTAIN_CHAT_DEV', JSON.stringify(this.historyPengembangan));
        } catch (e) {
          console.warn('Gagal menyimpan chat log ke storage:', e);
        }
      },

      updateEngineBadge() {
        this.updateModeUI();
      },

      updateModeUI() {
        const mode = this.currentMode;
        const tabOp = document.getElementById('tabAssistantOperasional');
        const tabDev = document.getElementById('tabAssistantPengembangan');
        const badgePill = document.getElementById('assistantBadgePill');
        const modeLabel = document.getElementById('assistantModeLabel');
        const iconEl = document.getElementById('assistantHeaderIcon');
        const inputEl = document.getElementById('inputAssistantQuery');
        const chipsContainer = document.getElementById('assistantQuickChips');

        if (mode === 'operasional') {
          if (tabOp) tabOp.className = 'flex-1 py-1.5 px-3 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5 transition bg-blue-600 text-white';
          if (tabDev) tabDev.className = 'flex-1 py-1.5 px-3 rounded-[10px] text-xs font-medium flex items-center justify-center gap-1.5 transition text-slate-600 hover:text-slate-900 hover:bg-white';
          if (badgePill) {
            badgePill.textContent = 'Operasional';
            badgePill.className = 'px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600';
          }
          if (modeLabel) modeLabel.textContent = 'Mesin lokal cepat & bebas kuota';
          if (iconEl) iconEl.innerHTML = uiIcon('shield');
          if (inputEl) inputEl.placeholder = 'Tanya kas, meja open tab, KDS, SOP void/kasbon, resep...';

          if (chipsContainer) chipsContainer.remove();
        } else {
          // PENGEMBANGAN (GEMINI AI)
          if (tabOp) tabOp.className = 'flex-1 py-1.5 px-3 rounded-[10px] text-xs font-medium flex items-center justify-center gap-1.5 transition text-slate-600 hover:text-slate-900 hover:bg-white';
          if (tabDev) tabDev.className = 'flex-1 py-1.5 px-3 rounded-[10px] text-xs font-semibold flex items-center justify-center gap-1.5 transition bg-blue-600 text-white';
          if (badgePill) {
            badgePill.textContent = 'Gemini AI';
            badgePill.className = 'px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700';
          }
          const rawKey = (localStorage.getItem('CAPTAIN_GEMINI_KEY') || '').trim().replace(/['"\s]/g, '');
          const activeModel = (localStorage.getItem('CAPTAIN_GEMINI_ACTIVE_MODEL') || 'gemini-2.0-flash').replace(/^models\//, '');
          if (modeLabel) modeLabel.textContent = rawKey ? `${activeModel} aktif` : 'Belum ada API Key';
          if (iconEl) iconEl.innerHTML = uiIcon('sparkle');
          if (inputEl) inputEl.placeholder = 'Diskusikan ide promo, konten sosmed, inovasi kedai...';

          if (chipsContainer) chipsContainer.remove();
        }
      },

      switchMode(mode, isInitial = false) {
        this.currentMode = mode;
        localStorage.setItem('CAPTAIN_ASSISTANT_MODE', mode);
        this.updateModeUI();

        if (mode === 'operasional') {
          if (this.historyOperasional.length === 0) {
            this.addMessage('assistant', `**Asisten Operasional siap membantu.**\n\nTanyakan ringkasan kas, meja open tab, antrean KDS overdue, atau panduan SOP & resep racikan.`, [], 'operasional');
          } else {
            this.renderHistory('operasional');
          }
        } else {
          // Mode Pengembangan
          if (this.historyPengembangan.length === 0) {
            this.addMessage('assistant', `**Asisten Pengembangan Bisnis (Google Gemini).**\n\nDiskusikan ide promosi kedai, konten media sosial, inovasi menu, atau cara meningkatkan penjualan.`, [], 'pengembangan');
          } else {
            this.renderHistory('pengembangan');
          }
        }
      },

      renderHistory(mode) {
        const list = document.getElementById('assistantMessagesList');
        if (!list) return;
        list.innerHTML = '';
        const historyArr = mode === 'operasional' ? this.historyOperasional : this.historyPengembangan;
        historyArr.forEach(msg => {
          this.renderBubble(msg.sender, msg.text, msg.actionButtons, mode);
        });
        list.scrollTop = list.scrollHeight;
      },

      getLiveContext() {
        const sm = (typeof ShiftEngine !== 'undefined' && typeof ShiftEngine.getCurrentShiftMetrics === 'function')
          ? ShiftEngine.getCurrentShiftMetrics()
          : null;
        const shiftOrders = sm ? sm.shiftOrders : appState.orders.filter(o => o.status !== 'BATAL' && o.status !== 'KADALUARSA' && isTodayDate(o.timestamp));
        const cashSum = sm ? sm.cashSales : shiftOrders.filter(o => o.paymentStatus === 'LUNAS' && o.paymentMethod === 'Tunai').reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
        const qrisSum = sm ? sm.qrisSales : shiftOrders.filter(o => o.paymentStatus === 'LUNAS' && o.paymentMethod !== 'Tunai').reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
        const totalRevenue = sm ? sm.totalRevenue : (cashSum + qrisSum);
        const openTabOrders = appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL' && o.status !== 'KADALUARSA');
        const openTabSum = openTabOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
        const overdueOrders = appState.orders.filter(o => o.status === 'DIPROSES' && o.createdAtMs && (Date.now() - o.createdAtMs) > 600000);
        const pendingSyncCount = (SyncQueue && SyncQueue.outboxCache) ? SyncQueue.outboxCache.length : 0;
        const activeDebtSum = appState.piutangAktif.reduce((s, p) => s + (Number(p.total_tagihan) || 0), 0);

        return {
          cashSum,
          qrisSum,
          totalRevenue,
          todayOrderCount: shiftOrders.length,
          openTabCount: new Set(openTabOrders.map(o => o.location)).size,
          openTabOrders,
          openTabSum,
          overdueOrders,
          pendingSyncCount,
          activeDebtSum,
          activeDebtCount: appState.piutangAktif.length
        };
      },

      updateContextBar() {
        const ctx = this.getLiveContext();
        const bar = document.getElementById('assistantContextBar');
        const dot = document.getElementById('assistantStatusDot');
        const subtext = document.getElementById('assistantSubtext');

        if (dot && subtext) {
          if (ctx.overdueOrders.length > 0) {
            dot.className = 'w-2 h-2 rounded-full bg-rose-500 animate-ping';
            subtext.textContent = `${ctx.overdueOrders.length} overdue`;
            subtext.className = 'text-xs font-mono text-rose-600 font-semibold leading-tight';
          } else if (ctx.pendingSyncCount > 0) {
            dot.className = 'w-2 h-2 rounded-full bg-amber-400';
            subtext.textContent = `${ctx.pendingSyncCount} antre sync`;
            subtext.className = 'text-xs font-mono text-amber-700 leading-tight';
          } else {
            dot.className = 'w-2 h-2 rounded-full bg-emerald-500';
            subtext.textContent = 'Operasional normal';
            subtext.className = 'text-xs font-mono text-slate-500 leading-tight';
          }
        }

        if (bar) bar.remove();
      },

      addMessage(sender, text, actionButtons = [], targetMode = this.currentMode) {
        const msgObj = { sender, text, actionButtons, timestamp: new Date() };
        if (targetMode === 'operasional') {
          this.historyOperasional.push(msgObj);
        } else {
          this.historyPengembangan.push(msgObj);
        }
        this.saveLocalChat();
        if (this.currentMode === targetMode) {
          this.renderBubble(sender, text, actionButtons, targetMode);
        }
      },

      renderBubble(sender, text, actionButtons = [], mode = this.currentMode) {
        const list = document.getElementById('assistantMessagesList');
        if (!list) return;

        const isUser = sender === 'user';
        const bubble = document.createElement('div');
        bubble.className = isUser ? 'flex justify-end' : 'flex justify-start';

        const safeFormattedText = escapeHtml(text).replace(/\n/g, '<br/>')
          .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
          .replace(/\*(.*?)\*/g, '<em>$1</em>')
          .replace(/`(.*?)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 font-mono text-xs">$1</code>');

        const senderHeader = mode === 'operasional'
          ? `<div class="text-xs font-semibold text-blue-700 mb-1 flex items-center gap-1">${uiIcon('shield', 'ic-sm')}<span>Asisten Operasional</span></div>`
          : `<div class="text-xs font-semibold text-amber-700 mb-1 flex items-center gap-1">${uiIcon('sparkle', 'ic-sm')}<span>Asisten Pengembangan</span></div>`;

        const actionBtnsHtml = (!isUser && Array.isArray(actionButtons) && actionButtons.length > 0)
          ? `<div class="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
              ${actionButtons.map(btn => {
                if (btn.action) {
                  const safeAction = escapeHtml(btn.action);
                  const safePayload = btn.payload ? `'${escapeHtml(String(btn.payload))}'` : 'null';
                  return `<button type="button" onclick="CaptainAssistantEngine.dispatchAction('${safeAction}', ${safePayload})" class="px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition active:scale-95">${escapeHtml(btn.label)}</button>`;
                } else if (btn.prompt) {
                  const safePrompt = escapeHtml(btn.prompt).replace(/'/g, "\\'");
                  return `<button type="button" onclick="askAssistantPrompt('${safePrompt}')" class="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition active:scale-95">${escapeHtml(btn.label)}</button>`;
                }
                return '';
              }).join('')}
            </div>`
          : '';

        bubble.innerHTML = `
          <div class="max-w-[85%] rounded-[14px] p-3 ${isUser ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-800'}">
            ${!isUser ? senderHeader : ''}
            <div class="text-xs sm:text-sm leading-relaxed">${safeFormattedText}</div>
            ${actionBtnsHtml}
          </div>
        `;
        list.appendChild(bubble);
        list.scrollTop = list.scrollHeight;
      },

      async processQuery(rawQuery) {
        const query = (rawQuery || '').trim();
        if (!query) return;

        this.addMessage('user', query);
        const lower = query.toLowerCase();
        const ctx = this.getLiveContext();

        // =========================================================================
        // 1. JIKA DALAM MODE OPERASIONAL: 100% DETERMINISTIK & ZERO LATENCY (<10ms)
        // =========================================================================
        if (this.currentMode === 'operasional') {
          // 0. GREETING & PRESENCE
          if (/^(halo|hai|hi|hey|tes|test|assalamu|pagi|siang|sore|malam|halo capt|halo captain|oy|bro|capt|captain)\b/i.test(lower.trim()) ||
              lower.trim() === 'p' ||
              /apakah (anda|kamu) (di\s*sini|aktif|online)|(anda|kamu) di\s*sini|siapa kamu|apakah ada orang/i.test(lower)) {
            return this.addMessage('assistant', `**Asisten Operasional aktif.** Siap membantu cek kas, meja open tab, antrean KDS, dan SOP racikan. Ada yang ingin dicek?`, [
              { label: 'Kas hari ini', prompt: 'Berapa ringkasan kas & penjualan hari ini?' },
              { label: 'Cek overdue', prompt: 'Apakah ada tiket racikan overdue atau kendala?' },
              { label: 'Meja Open Tab', prompt: 'Tampilkan daftar meja Open Tab yang aktif' }
            ]);
          }

          // 1. KAS / OMSET
          if (/kas|omset|uang|setoran|mutasi|penjualan|omzet|keuangan|lunas/i.test(lower)) {
            const reply = `**Ringkasan Penjualan Shift Ini:**\n` +
              `• **Kas Tunai:** ${formatRupiah(ctx.cashSum)}\n` +
              `• **Mutasi QRIS:** ${formatRupiah(ctx.qrisSum)}\n` +
              `• **Total Omset Terbayar:** ${formatRupiah(ctx.totalRevenue)}\n` +
              `• **Jumlah Transaksi Selesai:** ${ctx.todayOrderCount} transaksi\n` +
              `• **Piutang Kasbon Berjalan:** ${formatRupiah(ctx.activeDebtSum)} (${ctx.activeDebtCount} tagihan)`;
            return this.addMessage('assistant', reply, [
              { label: 'Cek Meja Open Tab', prompt: 'Tampilkan daftar meja Open Tab yang aktif' },
              { label: 'Buku piutang', action: 'OPEN_DEBT' }
            ]);
          }

          // 2. OVERDUE
          if (/overdue|lama|telat|macet|antre|kds|barista|seduh/i.test(lower)) {
            if (ctx.overdueOrders.length === 0) {
              return this.addMessage('assistant', `**Antrean Barista lancar.**\nTidak ada tiket yang melebihi 10 menit (overdue).`, [
                { label: 'Buka layar KDS', action: 'SWITCH_TO_KDS' }
              ]);
            } else {
              const listStr = ctx.overdueOrders.map(o => {
                const mins = Math.floor((Date.now() - (o.createdAtMs || Date.now())) / 60000);
                return `• **${o.location}** (#${o.orderId}) - ${o.customerName} (${mins} menit)`;
              }).join('\n');
              const reply = `**Perhatian: ${ctx.overdueOrders.length} tiket overdue (>10 menit):**\n${listStr}\n\n*Saran:* Prioritaskan penyajian meja tersebut di bar.`;
              return this.addMessage('assistant', reply, [
                { label: 'Masuk layar KDS', action: 'SWITCH_TO_KDS' }
              ]);
            }
          }

          // 3. OPEN TAB
          if (/open tab|meja aktif|meja|tagihan|belum bayar|ronde/i.test(lower)) {
            if (ctx.openTabOrders.length === 0) {
              return this.addMessage('assistant', `**Status Open Tab:**\nBelum ada meja dengan status Open Tab aktif.`, [
                { label: 'Buka POS', action: 'OPEN_POS' }
              ]);
            } else {
              const tableMap = {};
              ctx.openTabOrders.forEach(o => {
                if (!tableMap[o.location]) tableMap[o.location] = { total: 0, count: 0, customer: o.customerName };
                tableMap[o.location].total += Number(o.totalPrice) || 0;
                tableMap[o.location].count += 1;
              });
              const tableList = Object.entries(tableMap).map(([loc, data]) => {
                return `• **${loc}** (${data.customer}): **${formatRupiah(data.total)}** [${data.count} ronde]`;
              }).join('\n');
              const reply = `**Daftar Meja Open Tab Aktif (${ctx.openTabCount} meja):**\n${tableList}\n\n*Total Akumulasi Tagihan:* **${formatRupiah(ctx.openTabSum)}**`;
              const actions = Object.keys(tableMap).slice(0, 3).map(loc => ({
                label: `Pelunasan ${loc}`,
                action: 'OPEN_CHECKOUT_TAB',
                payload: loc
              }));
              return this.addMessage('assistant', reply, actions);
            }
          }

          // 4. VOID
          if (/void|batal|cancel|hapus|salah input/i.test(lower)) {
            const reply = `**SOP Pembatalan / Soft-Void Transaksi:**\n` +
              `1. **Otorisasi Manajer:** Void hanya dapat disetujui menggunakan **PIN Supervisor/Owner**.\n` +
              `2. **Wajib Alasan:** Kasir/manajer wajib menginput alasan pembatalan.\n` +
              `3. **Jejak Audit:** Data tidak dihapus permanen, status diubah menjadi **BATAL** dan tercatat di **Audit_Log**.\n` +
              `4. **Buku Piutang:** Jika tiket berasal dari Kasbon, tagihan otomatis dicabut dari piutang aktif.`;
            return this.addMessage('assistant', reply, [
              { label: 'Cek kas shift', prompt: 'Berapa ringkasan kas & penjualan hari ini?' }
            ]);
          }

          // 5. KASBON
          if (/kasbon|piutang|bon|utang|tempo/i.test(lower)) {
            const reply = `**SOP Kasbon & Pencatatan Piutang:**\n` +
              `1. **Hak Akses:** Kasbon hanya untuk pelanggan loyal / staf terdaftar.\n` +
              `2. **Jatuh Tempo:** Default tempo kasbon adalah **3 hari kalender**.\n` +
              `3. **Pelunasan:** Saat pelanggan melunasi (Tunai/QRIS), buka Buku Kasbon lalu catat pelunasan.\n\n` +
              `*Status saat ini:* Ada **${ctx.activeDebtCount} tagihan kasbon aktif** dengan total **${formatRupiah(ctx.activeDebtSum)}**.`;
            return this.addMessage('assistant', reply, [
              { label: 'Buku piutang', action: 'OPEN_DEBT' }
            ]);
          }

          // 6. RESEP
          if (/resep|racikan|rasio|v60|pour over|kopi susu|americano|matcha|suhu/i.test(lower)) {
            let recipeText = `**SOP Racikan Barista:**\n\n`;
            if (/v60|pour over|filter/i.test(lower)) {
              recipeText += `**Specialty Pour Over (V60):**\n` +
                `• Rasio: **1:15** (15g beans medium-fine : 225ml air 90°C–93°C)\n` +
                `• Waktu Seduh: **2:30 – 3:00 menit**\n` +
                `• Tuangan: Bloom 45 ml (45s), ke-2 s.d. 135 ml, ke-3 s.d. 225 ml.`;
            } else if (/kopi susu|sejawat/i.test(lower)) {
              recipeText += `**Es Kopi Susu Sejawat (Signature):**\n` +
                `• Double Shot Espresso: **36 – 40 ml**\n` +
                `• Fresh Milk / UHT: **100 ml**\n` +
                `• Gula Aren Cair: **20 – 25 ml** (Less sweet: 12 ml)\n` +
                `• Es Batu: **120 gram**`;
            } else if (/matcha/i.test(lower)) {
              recipeText += `**Matcha Latte:**\n` +
                `• Bubuk Uji Matcha: **8 gram** (larutkan dalam 30 ml air panas 80°C)\n` +
                `• Fresh Milk: **120 ml** + Simple Syrup **15 ml** + Es 120g.`;
            } else {
              recipeText += `• **Es Kopi Susu Sejawat:** Double espresso 38ml + 100ml susu + 25ml aren + 120g es.\n` +
                `• **V60 Pour Over:** 15g beans : 225ml air 92°C (Rasio 1:15, waktu 2:45m).\n` +
                `• **Americano:** Double shot espresso + 150ml air mineral.\n` +
                `• **Matcha Latte:** 8g matcha + 30ml air 80°C + 120ml fresh milk.`;
            }
            return this.addMessage('assistant', recipeText, [
              { label: 'Resep kopi susu', prompt: 'Resep es kopi susu sejawat' },
              { label: 'Resep V60', prompt: 'Resep rasio pour over v60' }
            ]);
          }

          // 7. SYNC
          if (/sync|sinkron|offline|online|internet|outbox|jaringan/i.test(lower)) {
            const isOnline = SyncQueue.networkOnline && navigator.onLine;
            const reply = `**Status Sinkronisasi & Koneksi:**\n` +
              `• Status Jaringan: **${isOnline ? 'Online (Terhubung)' : 'Offline (Terputus)'}**\n` +
              `• Antrean Outbox Lokal: **${ctx.pendingSyncCount} transaksi tertunda**\n\n` +
              `*Catatan:* Seluruh transaksi kasir tetap tersimpan aman di perangkat lokal dan akan tersinkron otomatis saat online.`;
            return this.addMessage('assistant', reply, [
              { label: 'Sinkronkan', action: 'FORCE_SYNC' }
            ]);
          }

          // 8. OPERASIONAL FALLBACK (BEBAS FALSE POSITIVE)
          return this.addMessage('assistant', `**Asisten Operasional** fokus pada bantuan kasir, KDS, status meja, dan SOP racikan.\n\nUntuk diskusi strategi bisnis, promo, atau inovasi menu, beralih ke tab **Pengembangan**.`, [
            { label: 'Asisten pengembangan', action: 'SWITCH_MODE_PENGEMBANGAN' },
            { label: 'Kas hari ini', prompt: 'Berapa ringkasan kas & penjualan hari ini?' }
          ]);
        }

        // =========================================================================
        // 2. JIKA DALAM MODE PENGEMBANGAN (GOOGLE GEMINI AI SMART AUTO-DISCOVERY)
        // =========================================================================
        const rawGeminiKey = localStorage.getItem('CAPTAIN_GEMINI_KEY') || '';
        const geminiKey = rawGeminiKey.trim().replace(/['"\s]/g, '');
        if (!geminiKey) {
          return this.addMessage('assistant', `**API Key Gemini belum dipasang.**\n\nMasukkan Gemini API Key di Pengaturan -> Admin.`, [
            { label: 'Pengaturan', action: 'OPEN_SETTINGS' }
          ]);
        }

        if (!navigator.onLine) {
          return this.addMessage('assistant', `**Koneksi internet terputus.**\n\nAsisten Pengembangan membutuhkan koneksi internet untuk menghubungi Google Gemini.`, [
            { label: 'Asisten operasional', action: 'SWITCH_MODE_OPERASIONAL' }
          ]);
        }

        // Tampilkan indikator loading sementara
        const loadingMsgId = `loading-${Date.now()}`;
        const list = document.getElementById('assistantMessagesList');
        if (list) {
          const loadEl = document.createElement('div');
          loadEl.id = loadingMsgId;
          loadEl.className = 'flex justify-start';
          loadEl.innerHTML = `
            <div class="max-w-[85%] rounded-[14px] p-3 bg-white border border-slate-200 text-slate-700 flex items-center gap-2">
              ${uiIcon('refresh', 'ic-sm animate-spin text-blue-600')}
              <span class="text-xs font-medium text-slate-600">Menyusun jawaban...</span>
            </div>
          `;
          list.appendChild(loadEl);
          list.scrollTop = list.scrollHeight;
        }

        try {
          const systemPrompt = `Anda adalah Konsultan Strategis & Kreatif Pengembangan Bisnis untuk kedai kopi "CAPTAIN COFFEE" (CAPTAIN.CO.CH).
Tugas Anda adalah berdiskusi dengan pemilik kedai atau manajer tentang:
- Ide kampanye promo kreatif, diskon menarik, dan solusi praktis saat kedai sepi.
- Pembuatan ide konten media sosial (Instagram Reels, TikTok, Story) lengkap dengan saran caption atau hook video.
- Inovasi menu kopi & non-kopi, racikan minuman baru, bundling paket hemat.
- Tips meningkatkan rata-rata belanja meja (upselling) dan kepuasan pelanggan loyal.

Konteks data live kedai hari ini:
- Kas Terbayar Tunai: ${formatRupiah(ctx.cashSum)}
- Mutasi QRIS Terbayar: ${formatRupiah(ctx.qrisSum)}
- Total Omset Terbayar Hari Ini: ${formatRupiah(ctx.totalRevenue)} (${ctx.todayOrderCount} transaksi)
- Meja Open Tab Aktif: ${ctx.openTabCount} meja (Akumulasi tagihan: ${formatRupiah(ctx.openTabSum)})
- Kasbon Piutang Berjalan: ${formatRupiah(ctx.activeDebtSum)}

Format jawaban: Berikan jawaban yang ramah, santun, inspiratif, terstruktur dengan poin-poin jelas dan aplikatif dalam Bahasa Indonesia. Maksimal 3-4 paragraf/poin agar nyaman dibaca kasir/owner di layar POS.`;

          const payloadBody = {
            contents: [
              { role: 'user', parts: [{ text: `${systemPrompt}\n\nPertanyaan/Topik Diskusi: ${query}` }] }
            ],
            generationConfig: {
              maxOutputTokens: 650,
              temperature: 0.75
            }
          };

          // Dapatkan daftar model yang didukung akun Google pengguna
          let candidateModels = [];
          try {
            candidateModels = await this.fetchSupportedGeminiModels(geminiKey);
          } catch (e) {
            candidateModels = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
          }

          // Prioritaskan model aktif yang pernah berhasil sebelumnya
          const activePref = (localStorage.getItem('CAPTAIN_GEMINI_ACTIVE_MODEL') || '').replace(/^models\//, '');
          if (activePref && candidateModels.includes(activePref)) {
            candidateModels = [activePref, ...candidateModels.filter(m => m !== activePref)];
          }

          let resp = null;
          let successfulModel = null;
          let lastErrorData = null;
          let lastStatusCode = null;

          // Batasi maksimal coba 4 model terbaik dengan timeout independen 7.5 detik per percobaan
          const modelsToTry = candidateModels.slice(0, 4);

          for (let i = 0; i < modelsToTry.length; i++) {
            const modelName = modelsToTry[i];
            const attemptCtrl = new AbortController();
            const attemptTid = setTimeout(() => attemptCtrl.abort(), 7500);

            try {
              const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payloadBody),
                signal: attemptCtrl.signal
              });
              clearTimeout(attemptTid);
              resp = r;
              lastStatusCode = r.status;

              if (r.ok) {
                successfulModel = modelName;
                break;
              }

              lastErrorData = await r.clone().json().catch(() => ({}));
              console.warn(`[Gemini AI] Model ${modelName} respon ${r.status}:`, lastErrorData);

              // Jika 400 (API key invalid) atau 403 (Permission denied), jangan coba model lain
              if (r.status === 400 || r.status === 403) {
                break;
              }

              // Jika 503 (High Demand spike), beri jeda napas 500ms lalu coba model cadangan
              if (r.status === 503 && i < modelsToTry.length - 1) {
                await new Promise(res => setTimeout(res, 500));
              }
            } catch (netErr) {
              clearTimeout(attemptTid);
              console.warn(`[Gemini AI] Model ${modelName} timeout/network error:`, netErr);
            }
          }

          document.getElementById(loadingMsgId)?.remove();

          if (resp && resp.ok && successfulModel) {
            const cleanActive = successfulModel.replace(/^models\//, '');
            localStorage.setItem('CAPTAIN_GEMINI_ACTIVE_MODEL', cleanActive);
            this.updateModeUI();

            const data = await resp.json();
            const replyText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (replyText) {
              return this.addMessage('assistant', replyText, [
                { label: 'Ide promo lain', prompt: 'Berikan ide promo alternatif lain yang hemat biaya' },
                { label: 'Draft caption IG', prompt: 'Tuliskan draft caption Instagram lengkap dengan hashtag untuk ide promo tadi' }
              ]);
            }
          }

          // Jika semua kandidat gagal:
          const googleMsg = lastErrorData?.error?.message || lastErrorData?.message || '';
          const statusCode = lastStatusCode || (resp ? resp.status : 'ERR');
          console.warn('Gemini Final Status:', statusCode, lastErrorData);

          let friendlyErr = `**Kendala server Gemini AI (kode ${statusCode}).**`;
          if (statusCode === 400 || /API_KEY_INVALID|key not valid/i.test(googleMsg)) {
            friendlyErr = `**Kunci API tidak valid (kode 400).**\n\nDetail: *"${googleMsg || 'API key not valid'}"*\n\nPastikan kunci disalin lengkap dari Google AI Studio (diawali AIzaSy...).`;
            return this.addMessage('assistant', friendlyErr, [
              { label: 'Buka Pengaturan API Key', action: 'OPEN_SETTINGS' }
            ]);
          } else if (statusCode === 403) {
            friendlyErr = `**Akses API ditolak (kode 403).**\n\nDetail: *"${googleMsg || 'Permission denied'}"*\n\nPeriksa batasan API di Google AI Studio.`;
            return this.addMessage('assistant', friendlyErr, [
              { label: 'Buka Pengaturan', action: 'OPEN_SETTINGS' }
            ]);
          } else if (statusCode === 404) {
            friendlyErr = `**Model AI tidak ditemukan (kode 404).**\n\nBuka **Pengaturan** lalu klik **Tes & Deteksi Model** untuk memilih model aktif.`;
            return this.addMessage('assistant', friendlyErr, [
              { label: 'Deteksi Model di Pengaturan', action: 'OPEN_SETTINGS' },
              { label: 'Asisten Operasional', action: 'SWITCH_MODE_OPERASIONAL' }
            ]);
          } else if (statusCode === 503) {
            friendlyErr = `**Server Google Gemini sedang penuh (kode 503).**\n\nSistem sudah mencoba ${modelsToTry.length} model cadangan. Coba lagi dalam 10–15 detik, atau gunakan Asisten Operasional.`;
            return this.addMessage('assistant', friendlyErr, [
              { label: 'Coba lagi', prompt: query },
              { label: 'Asisten Operasional', action: 'SWITCH_MODE_OPERASIONAL' },
              { label: 'Tes Model di Pengaturan', action: 'OPEN_SETTINGS' }
            ]);
          } else if (statusCode === 429) {
            friendlyErr = `**Batas kuota Google AI tercapai (kode 429).**\n\nTunggu sekitar 20 detik lalu klik **Coba lagi**.`;
            return this.addMessage('assistant', friendlyErr, [
              { label: 'Coba lagi', prompt: query },
              { label: 'Asisten Operasional', action: 'SWITCH_MODE_OPERASIONAL' }
            ]);
          } else if (googleMsg) {
            friendlyErr += `\n\nDetail: *"${googleMsg}"*`;
          }

          return this.addMessage('assistant', friendlyErr, [
            { label: 'Coba lagi', prompt: query },
            { label: 'Asisten Operasional', action: 'SWITCH_MODE_OPERASIONAL' },
            { label: 'Pengaturan', action: 'OPEN_SETTINGS' }
          ]);

        } catch (geminiErr) {
          document.getElementById(loadingMsgId)?.remove();
          console.warn('Gemini AI error:', geminiErr);
          const isTimeout = geminiErr.name === 'AbortError';
          return this.addMessage('assistant', isTimeout
            ? `*Waktu tunggu respons habis (8 detik).* Periksa jaringan internet lalu coba lagi.`
            : `Terjadi kesalahan jaringan saat menghubungi Gemini AI.`, [
            { label: 'Coba lagi', prompt: query }
          ]);
        }
      },

      dispatchAction(actionName, payload) {
        switch (actionName) {
          case 'SWITCH_MODE_OPERASIONAL':
            this.switchMode('operasional');
            break;
          case 'SWITCH_MODE_PENGEMBANGAN':
            this.switchMode('pengembangan');
            break;
          case 'OPEN_SETTINGS':
            openModal('modalSettings');
            break;
          case 'OPEN_CHECKOUT_TAB':
            openCheckoutTabModal(payload);
            break;
          case 'SWITCH_TO_KDS':
            switchRole('barista');
            break;
          case 'OPEN_POS':
            if (typeof openPosModal === 'function') openPosModal();
            else openModal('modalPos');
            break;
          case 'OPEN_DEBT':
            openModal('modalPiutang');
            break;
          case 'FORCE_SYNC':
            forceSyncNow();
            break;
          default:
            console.warn('Action tidak dikenali:', actionName);
        }
      }
    };
    window.CaptainAssistantEngine = CaptainAssistantEngine;
    window.toggleCaptainAssistant = toggleCaptainAssistant;
    window.openCaptainAssistantModal = openCaptainAssistantModal;

    function openCaptainAssistantModal() { toggleCaptainAssistant(); }

    function toggleCaptainAssistant() {
      const drawer = document.getElementById('drawerCaptainAssistant');
      if (!drawer) return;
      const isHidden = drawer.classList.contains('hidden');
      if (isHidden) {
        CaptainAssistantEngine.ensureInitialized();
        drawer.classList.remove('hidden');
        CaptainAssistantEngine.isOpen = true;
        CaptainAssistantEngine.updateContextBar();
        if (!('ontouchstart' in window) && window.innerWidth >= 1024) {
          document.getElementById('inputAssistantQuery')?.focus();
        }
      } else {
        drawer.classList.add('hidden');
        CaptainAssistantEngine.isOpen = false;
      }
    }

    function clearAssistantChat() {
      if (CaptainAssistantEngine.currentMode === 'operasional') {
        CaptainAssistantEngine.historyOperasional = [];
      } else {
        CaptainAssistantEngine.historyPengembangan = [];
      }
      CaptainAssistantEngine.saveLocalChat();
      const list = document.getElementById('assistantMessagesList');
      if (list) list.innerHTML = '';
      CaptainAssistantEngine.switchMode(CaptainAssistantEngine.currentMode, true);
    }

    function downloadAssistantChatLog() {
      const mode = CaptainAssistantEngine.currentMode;
      const historyArr = mode === 'operasional' 
        ? CaptainAssistantEngine.historyOperasional 
        : CaptainAssistantEngine.historyPengembangan;
      const modeTitle = mode === 'operasional' ? 'ASISTEN OPERASIONAL (POS, KDS & SOP)' : 'ASISTEN PENGEMBANGAN (GEMINI AI)';
      
      const now = new Date();
      const dateStr = now.toLocaleDateString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-');
      const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      let txt = `====================================================================\n`;
      txt += `CAPTAIN COFFEE - ARSIP LOG CHAT ASSISTANT\n`;
      txt += `Tanggal & Waktu Ekspor : ${dateStr} ${timeStr} WIB\n`;
      txt += `Kategori Mode          : ${modeTitle}\n`;
      txt += `Jumlah Riwayat Pesan   : ${historyArr.length} pesan\n`;
      txt += `====================================================================\n\n`;

      if (historyArr.length === 0) {
        txt += `(Belum ada riwayat percakapan pada sesi mode ini)\n`;
      } else {
        historyArr.forEach((msg, idx) => {
          const senderLabel = msg.sender === 'user' ? 'KASIR / OWNER' : (mode === 'operasional' ? 'ASISTEN OPERASIONAL' : 'ASISTEN PENGEMBANGAN (GEMINI AI)');
          const ts = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
          txt += `[#${idx + 1}] [${ts}] ${senderLabel}:\n`;
          txt += `${msg.text}\n\n`;
          txt += `--------------------------------------------------------------------\n\n`;
        });
      }

      txt += `\n====================================================================\n`;
      txt += `Akhir Catatan Log Chat | CAPTAIN.CO.CH\n`;
      txt += `====================================================================\n`;

      const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Captain_ChatLog_${mode}_${dateStr}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Log chat ${mode} berhasil disimpan (.txt)`, 'emerald');
    }

    function askAssistantPrompt(text) {
      CaptainAssistantEngine.ensureInitialized();
      if (document.getElementById('drawerCaptainAssistant')?.classList.contains('hidden')) {
        toggleCaptainAssistant();
      }
      CaptainAssistantEngine.processQuery(text);
    }

    function handleAssistantSubmit(e) {
      if (e) e.preventDefault();
      const input = document.getElementById('inputAssistantQuery');
      if (!input) return;
      const val = input.value.trim();
      if (!val) return;
      input.value = '';
      CaptainAssistantEngine.processQuery(val);
    }

    /*************************************************************************
     * S. THERMAL PRINTER ENGINE & CUSTOM RECEIPT FORMATTER (FASE 6)
     * SUPPORT: DIRECT WEB BLUETOOTH (ZERO-DIALOG) + NATIVE PRINT FALLBACK
     *************************************************************************/
    const ThermalPrinterEngine = {
      defaultSettings: {
        paperWidth: '58',
        autoPrintCashier: true, // Default aktif: struk kasir otomatis tercetak
        autoPrintBarista: false,
        autoOpenDrawerCash: true,
        showLogo: true,
        logoBase64: '',
        storeName: '"your daily caffeine needs"',
        storeAddress: 'Jl. Raya Buluagung, Ds. Sengonagung,\nKec. Purwosari, Pasuruan (67162).',
        storeContact: 'instagram @captain.co.ch',
        showWifi: true,
        wifiInfo: 'wifi: captaincoffee\npass: temansejawat',
        footerNote: 'wifi: captaincoffee\npass: temansejawat'
      },

      bluetoothDevice: null,
      bluetoothCharacteristic: null,
      isBluetoothConnecting: false,
      _manualDisconnect: false,
      _reconnectTimer: null,
      _reconnectAttempts: 0,

      getSettings() {
        // Auto-migrate identitas default hanya jika key belum pernah disimpan atau masih bawaan lama (Melati)
        const savedName = localStorage.getItem('CAPTAIN_PRINTER_STORE_NAME');
        const savedAddr = localStorage.getItem('CAPTAIN_PRINTER_STORE_ADDR');
        const savedContact = localStorage.getItem('CAPTAIN_PRINTER_STORE_CONTACT');
        const savedWifi = localStorage.getItem('CAPTAIN_PRINTER_WIFI');
        const savedFooter = localStorage.getItem('CAPTAIN_PRINTER_FOOTER');
        if (savedAddr === null || savedAddr.includes('Melati') || savedWifi === null || savedWifi.includes('teman sejawat')) {
          if (savedName === null || (savedAddr && savedAddr.includes('Melati'))) localStorage.setItem('CAPTAIN_PRINTER_STORE_NAME', this.defaultSettings.storeName);
          if (savedAddr === null || savedAddr.includes('Melati')) localStorage.setItem('CAPTAIN_PRINTER_STORE_ADDR', this.defaultSettings.storeAddress);
          if (savedContact === null || (savedAddr && savedAddr.includes('Melati'))) localStorage.setItem('CAPTAIN_PRINTER_STORE_CONTACT', this.defaultSettings.storeContact);
          if (savedWifi === null || savedWifi.includes('teman sejawat')) localStorage.setItem('CAPTAIN_PRINTER_WIFI', this.defaultSettings.wifiInfo);
          if (savedFooter === null || (savedFooter && savedFooter.includes('teman sejawat'))) localStorage.setItem('CAPTAIN_PRINTER_FOOTER', this.defaultSettings.footerNote);
        }

        const getStr = (k, def) => {
          const v = localStorage.getItem(k);
          return v !== null ? v : def;
        };

        return {
          paperWidth: localStorage.getItem('CAPTAIN_PRINTER_WIDTH') || this.defaultSettings.paperWidth,
          autoPrintCashier: localStorage.getItem('CAPTAIN_PRINTER_AUTOPRINT_CASHIER') !== 'false',
          autoPrintBarista: localStorage.getItem('CAPTAIN_PRINTER_AUTOPRINT_BARISTA') === 'true',
          autoOpenDrawerCash: localStorage.getItem('CAPTAIN_PRINTER_AUTODRAWER') !== 'false',
          showLogo: localStorage.getItem('CAPTAIN_PRINTER_SHOW_LOGO') !== 'false',
          logoBase64: localStorage.getItem('CAPTAIN_PRINTER_LOGO') || '',
          storeName: getStr('CAPTAIN_PRINTER_STORE_NAME', this.defaultSettings.storeName),
          storeAddress: getStr('CAPTAIN_PRINTER_STORE_ADDR', this.defaultSettings.storeAddress),
          storeContact: getStr('CAPTAIN_PRINTER_STORE_CONTACT', this.defaultSettings.storeContact),
          showWifi: localStorage.getItem('CAPTAIN_PRINTER_SHOW_WIFI') !== 'false',
          wifiInfo: (() => {
            const w = localStorage.getItem('CAPTAIN_PRINTER_WIFI');
            if (w === null || w.includes('teman sejawat')) {
              localStorage.setItem('CAPTAIN_PRINTER_WIFI', 'wifi: captaincoffee\npass: temansejawat');
              return 'wifi: captaincoffee\npass: temansejawat';
            }
            return w;
          })(),
          footerNote: (() => {
            const f = localStorage.getItem('CAPTAIN_PRINTER_FOOTER');
            if (f === null || f.includes('teman sejawat')) {
              localStorage.setItem('CAPTAIN_PRINTER_FOOTER', 'wifi: captaincoffee\npass: temansejawat');
              return 'wifi: captaincoffee\npass: temansejawat';
            }
            return f;
          })(),
        };
      },

      init() {
        this.updateBluetoothUI('disconnected');
        this.tryRestorePermittedBluetoothDevice();
      },

      handleHeaderBadgeClick() {
        if (this.bluetoothCharacteristic && this.bluetoothDevice?.gatt?.connected) {
          openModal('modalSettings');
        } else {
          this.connectBluetooth();
        }
      },

      populateSettingsModal() {
        const s = this.getSettings();
        const widthEl = document.getElementById('settingPaperWidth') || document.getElementById('settingPrinterWidth');
        const autoCashEl = document.getElementById('settingAutoPrintReceipt') || document.getElementById('settingAutoPrintCashier');
        const autoBarEl = document.getElementById('settingAutoPrintChecker') || document.getElementById('settingAutoPrintBarista');
        const autoDrawerEl = document.getElementById('settingAutoOpenDrawer') || document.getElementById('settingAutoOpenDrawerCash');
        const showLogoEl = document.getElementById('settingShowLogo');
        const storeNameEl = document.getElementById('settingStoreName');
        const storeAddrEl = document.getElementById('settingStoreAddress');
        const storeContactEl = document.getElementById('settingStoreContact');
        const showWifiEl = document.getElementById('settingShowWifi');
        const wifiInfoEl = document.getElementById('settingWifiInfo');
        const footerEl = document.getElementById('settingStoreFooter');

        if (widthEl) widthEl.value = s.paperWidth;
        if (autoCashEl) autoCashEl.checked = s.autoPrintCashier;
        if (autoBarEl) autoBarEl.checked = s.autoPrintBarista;
        if (autoDrawerEl) autoDrawerEl.checked = s.autoOpenDrawerCash;
        if (showLogoEl) showLogoEl.checked = s.showLogo;
        if (storeNameEl) storeNameEl.value = s.storeName;
        if (storeAddrEl) storeAddrEl.value = s.storeAddress;
        if (storeContactEl) storeContactEl.value = s.storeContact;
        if (showWifiEl) showWifiEl.checked = s.showWifi;
        if (wifiInfoEl) wifiInfoEl.value = s.wifiInfo;
        if (footerEl) footerEl.value = s.footerNote;

        this.updateLogoPreview(s.logoBase64);
        this.updateBluetoothUI(this.bluetoothCharacteristic ? 'connected' : 'disconnected', this.bluetoothDevice?.name || '');
      },

      saveSettingsFromModal(showNotification = false) {
        const widthEl = document.getElementById('settingPaperWidth') || document.getElementById('settingPrinterWidth');
        const autoCashEl = document.getElementById('settingAutoPrintReceipt') || document.getElementById('settingAutoPrintCashier');
        const autoBarEl = document.getElementById('settingAutoPrintChecker') || document.getElementById('settingAutoPrintBarista');
        const autoDrawerEl = document.getElementById('settingAutoOpenDrawer') || document.getElementById('settingAutoOpenDrawerCash');
        const showLogoEl = document.getElementById('settingShowLogo');
        const storeNameEl = document.getElementById('settingStoreName');
        const storeAddrEl = document.getElementById('settingStoreAddress');
        const storeContactEl = document.getElementById('settingStoreContact');
        const showWifiEl = document.getElementById('settingShowWifi');
        const wifiInfoEl = document.getElementById('settingWifiInfo');
        const footerEl = document.getElementById('settingStoreFooter');

        const width = widthEl?.value || '58';
        const autoCash = autoCashEl?.checked ? 'true' : 'false';
        const autoBar = autoBarEl?.checked ? 'true' : 'false';
        const autoDrawer = autoDrawerEl?.checked ? 'true' : 'false';
        const showLogo = showLogoEl?.checked ? 'true' : 'false';
        const storeName = (storeNameEl?.value || '').trim() || this.defaultSettings.storeName;
        const storeAddr = (storeAddrEl?.value || '').trim();
        const storeContact = (storeContactEl?.value || '').trim();
        const showWifi = showWifiEl?.checked ? 'true' : 'false';
        const wifiInfo = (wifiInfoEl?.value || '').trim();
        const footer = (footerEl?.value || '').trim();

        localStorage.setItem('CAPTAIN_PRINTER_WIDTH', width);
        localStorage.setItem('CAPTAIN_PRINTER_AUTOPRINT_CASHIER', autoCash);
        localStorage.setItem('CAPTAIN_PRINTER_AUTOPRINT_BARISTA', autoBar);
        localStorage.setItem('CAPTAIN_PRINTER_AUTODRAWER', autoDrawer);
        localStorage.setItem('CAPTAIN_PRINTER_SHOW_LOGO', showLogo);
        localStorage.setItem('CAPTAIN_PRINTER_STORE_NAME', storeName);
        localStorage.setItem('CAPTAIN_PRINTER_STORE_ADDR', storeAddr);
        localStorage.setItem('CAPTAIN_PRINTER_STORE_CONTACT', storeContact);
        localStorage.setItem('CAPTAIN_PRINTER_SHOW_WIFI', showWifi);
        localStorage.setItem('CAPTAIN_PRINTER_WIFI', wifiInfo);
        localStorage.setItem('CAPTAIN_PRINTER_FOOTER', footer);

        if (showNotification) {
          showToast('Pengaturan printer thermal berhasil disimpan!', 'emerald');
        }
      },

      // ==========================================
      // WEB BLUETOOTH DIRECT ESC/POS METHODS
      // ==========================================
      async connectBluetooth() {
        return this._doConnectBluetooth();
      },

      async connectBluetoothPrinter() {
        return this.connectBluetooth();
      },

      async _doConnectBluetooth() {
        if (!navigator.bluetooth) {
          showToast('Browser ini belum mendukung Web Bluetooth. Disarankan menggunakan Google Chrome di Android atau Windows.', 'pink');
          return;
        }

        try {
          this.isBluetoothConnecting = true;
          this.updateBluetoothUI('connecting');
          showToast('Mencari printer thermal Bluetooth...', 'cyan');

          const device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: [
              '000018f0-0000-1000-8000-00805f9b34fb', // Standard Print Service
              'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Vendor Thermal Print Service (RPP, Panda, Zywell, dll)
              '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC Transparent UART
              '0000fff0-0000-1000-8000-00805f9b34fb', // Generic BLE UART
              '0000ff00-0000-1000-8000-00805f9b34fb',
              '0000ffe0-0000-1000-8000-00805f9b34fb'  // CC2540 / HM-10 Serial
            ]
          });

          this._manualDisconnect = false;
          if (this._reconnectTimer) {
            clearTimeout(this._reconnectTimer);
            this._reconnectTimer = null;
          }

          await this._connectGattDevice(device, false);
          try {
            if (device.id) localStorage.setItem('CAPTAIN_LAST_BT_DEVICE_ID', device.id);
            if (device.name) localStorage.setItem('CAPTAIN_LAST_BT_DEVICE_NAME', device.name);
          } catch (_) {}

        } catch (err) {
          this.isBluetoothConnecting = false;
          this.handleBluetoothDisconnected(true);
          if (err.name !== 'NotFoundError') {
            console.error('Bluetooth connection error:', err);
            showToast(`Gagal koneksi Bluetooth: ${err.message || 'Coba ulangi'}`, 'pink');
          }
        }
      },

      async _connectGattDevice(device, isSilent = false) {
        if (!device || !device.gatt) throw new Error('Perangkat Bluetooth tidak valid');

        // Hindari duplikasi listener saat auto-reconnect
        if (!device._hasCapDisconnectListener) {
          device.addEventListener('gattserverdisconnected', () => {
            this.handleBluetoothDisconnected(false);
          });
          device._hasCapDisconnectListener = true;
        }

        const server = await device.gatt.connect();

        const preferredServicePrefixes = ['000018f0', 'e7810a71', '49535343', '0000fff0', '0000ff00', '0000ffe0'];
        const candidates = [];
        const services = await server.getPrimaryServices().catch(() => []);
        for (const service of services) {
          const svcUuid = String(service.uuid || '').toLowerCase();
          const svcBonus = preferredServicePrefixes.some(p => svcUuid.startsWith(p)) ? 10 : 0;
          const chars = await service.getCharacteristics().catch(() => []);
          for (const c of chars) {
            if (c.properties && (c.properties.write || c.properties.writeWithoutResponse)) {
              // Prioritaskan characteristic yang mendukung ACK (write with response) agar pengiriman logo besar tidak overflow
              const score = svcBonus + (c.properties.write ? 5 : 1);
              candidates.push({ c, score });
            }
          }
        }
        candidates.sort((a, b) => b.score - a.score);
        const characteristic = candidates.length > 0 ? candidates[0].c : null;
        this._safeBleChunkSize = null;

        if (!characteristic) {
          throw new Error('Tidak ditemukan write characteristic pada printer ini');
        }

        this.bluetoothDevice = device;
        this.bluetoothCharacteristic = characteristic;
        this.isBluetoothConnecting = false;
        this._reconnectAttempts = 0;
        this.updateBluetoothUI('connected', device.name || 'Thermal Printer');
        if (!isSilent) {
          showToast(`Terhubung ke printer Bluetooth: ${device.name || 'Printer'}!`, 'emerald');
        }
        return true;
      },

      async ensureConnected() {
        if (this.bluetoothCharacteristic && this.bluetoothDevice && this.bluetoothDevice.gatt && this.bluetoothDevice.gatt.connected) {
          return true;
        }
        if (this._manualDisconnect) return false;

        // Coba sambung ulang ke objek bluetoothDevice yang masih tersimpan di memori sesi
        if (this.bluetoothDevice && this.bluetoothDevice.gatt) {
          try {
            await this._connectGattDevice(this.bluetoothDevice, true);
            return true;
          } catch (_) {}
        }

        // Coba pulihkan dari izin Web Bluetooth persisten (jika didukung oleh Chrome Android/Desktop)
        return await this.tryRestorePermittedBluetoothDevice();
      },

      async tryRestorePermittedBluetoothDevice() {
        if (!navigator.bluetooth || typeof navigator.bluetooth.getDevices !== 'function') return false;
        if (this.bluetoothCharacteristic || this.isBluetoothConnecting || this._manualDisconnect) return false;
        try {
          const devices = await navigator.bluetooth.getDevices();
          if (!Array.isArray(devices) || devices.length === 0) return false;
          const lastId = localStorage.getItem('CAPTAIN_LAST_BT_DEVICE_ID');
          const lastName = localStorage.getItem('CAPTAIN_LAST_BT_DEVICE_NAME');
          const target = devices.find(d => (lastId && d.id === lastId) || (lastName && d.name === lastName)) || devices[0];
          if (!target) return false;
          this.bluetoothDevice = target;
          try {
            await this._connectGattDevice(target, true);
            showToast(`Printer Bluetooth (${target.name || 'Thermal'}) tersambung kembali.`, 'emerald');
            return true;
          } catch (gattErr) {
            // Di Chrome Android, terkadang GATT butuh paket iklan BLE (watchAdvertisements) setelah reload
            if (typeof target.watchAdvertisements === 'function' && !target._watchingAds) {
              target._watchingAds = true;
              target.addEventListener('advertisementreceived', async () => {
                if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
                  try {
                    await this._connectGattDevice(target, true);
                    showToast(`Printer Bluetooth (${target.name || 'Thermal'}) tersambung kembali.`, 'emerald');
                  } catch (_) {}
                }
              }, { once: true });
              target.watchAdvertisements().catch(() => {});
            }
            return false;
          }
        } catch (_) {
          return false;
        }
      },

      _scheduleAutoReconnect() {
        if (this._manualDisconnect || !this.bluetoothDevice) return;
        if (this._reconnectTimer) clearTimeout(this._reconnectTimer);
        if (this._reconnectAttempts >= 6) return;

        const delayMs = Math.min(15000, 2500 * Math.pow(1.5, this._reconnectAttempts));
        this._reconnectAttempts++;
        this._reconnectTimer = setTimeout(async () => {
          this._reconnectTimer = null;
          if (this._manualDisconnect || !this.bluetoothDevice) return;
          if (this.bluetoothCharacteristic && this.bluetoothDevice.gatt?.connected) return;
          try {
            await this._connectGattDevice(this.bluetoothDevice, true);
            showToast(`Printer Bluetooth (${this.bluetoothDevice.name || 'Thermal'}) tersambung kembali.`, 'emerald');
          } catch (_) {
            this._scheduleAutoReconnect();
          }
        }, delayMs);
      },

      disconnectBluetooth() {
        this._manualDisconnect = true;
        if (this._reconnectTimer) {
          clearTimeout(this._reconnectTimer);
          this._reconnectTimer = null;
        }
        if (this.bluetoothDevice && this.bluetoothDevice.gatt && this.bluetoothDevice.gatt.connected) {
          this.bluetoothDevice.gatt.disconnect();
        }
        this.bluetoothDevice = null;
        this.bluetoothCharacteristic = null;
        this.updateBluetoothUI('disconnected');
        showToast('Koneksi Bluetooth printer diputus.', 'cyan');
      },

      handleBluetoothDisconnected(clearDevice = false) {
        this.bluetoothCharacteristic = null;
        if (clearDevice || this._manualDisconnect) {
          this.bluetoothDevice = null;
        }
        this.updateBluetoothUI('disconnected');
        if (!clearDevice && !this._manualDisconnect && this.bluetoothDevice) {
          this._scheduleAutoReconnect();
        }
      },

      updateBluetoothUI(status, deviceName = '') {
        const dot = document.getElementById('thermalConnDot') || document.getElementById('btStatusDot');
        const statusText = document.getElementById('thermalConnStatusText') || document.getElementById('btStatusBadge');
        const nameEl = document.getElementById('thermalDeviceName') || document.getElementById('btDeviceName');
        const noticeEl = document.getElementById('thermalFallbackNotice');
        const btnConnect = document.getElementById('btnConnectThermal') || document.getElementById('btnConnectBluetooth');
        const btnDisconnect = document.getElementById('btnDisconnectThermal') || document.getElementById('btnDisconnectBluetooth');
        const headerBadge = document.getElementById('btHeaderBadge');
        const headerDot = document.getElementById('btHeaderDot');
        const headerText = document.getElementById('btHeaderText');
        const settingsDot = document.getElementById('printerStatusIndicatorDot');
        const settingsStatus = document.getElementById('printerStatusText');
        const settingsDevice = document.getElementById('printerDeviceNameText');

        if (status === 'connected') {
          if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
          if (statusText) {
            statusText.textContent = 'Direct Web Bluetooth: Terhubung (Nol Dialog)';
            statusText.className = 'font-semibold text-xs text-emerald-700';
          }
          if (nameEl) {
            nameEl.textContent = `Aktif: ${deviceName}`;
            nameEl.className = 'text-xs text-emerald-600 font-mono font-bold';
          }
          if (settingsDot) settingsDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
          if (settingsStatus) {
            settingsStatus.textContent = 'Terhubung (Direct Bluetooth)';
            settingsStatus.className = 'font-semibold text-xs text-emerald-700';
          }
          if (settingsDevice) settingsDevice.textContent = `Aktif: ${deviceName || 'Printer Thermal'}`;
          if (noticeEl) noticeEl.textContent = 'Mode Direct Web Bluetooth aktif: Struk kasir & checker barista dicetak otomatis tanpa pop-up dialog browser.';
          if (btnConnect) btnConnect.classList.add('hidden');
          if (btnDisconnect) btnDisconnect.classList.remove('hidden');

          if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
          const cleanName = deviceName.length > 14 ? deviceName.substring(0, 14) + '..' : (deviceName || 'Printer');
          if (headerText) headerText.textContent = cleanName;
          if (headerBadge) {
            headerBadge.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition';
            headerBadge.title = `Printer Bluetooth aktif: ${deviceName} (klik untuk pengaturan)`;
          }
        } else if (status === 'connecting') {
          if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping';
          if (statusText) {
            statusText.textContent = 'Direct Web Bluetooth: Menghubungkan...';
            statusText.className = 'font-semibold text-xs text-amber-700';
          }
          if (nameEl) {
            nameEl.textContent = 'Sedang menyambungkan...';
            nameEl.className = 'text-xs text-amber-600 font-mono';
          }
          if (settingsDot) settingsDot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping';
          if (settingsStatus) {
            settingsStatus.textContent = 'Menghubungkan...';
            settingsStatus.className = 'font-semibold text-xs text-amber-700';
          }
          if (settingsDevice) settingsDevice.textContent = 'Menyambungkan ke perangkat Bluetooth...';
          if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0';
          if (headerText) headerText.textContent = 'Menghubungkan...';
          if (headerBadge) {
            headerBadge.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 transition';
          }
        } else {
          if (dot) dot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400';
          if (statusText) {
            statusText.textContent = 'Direct Web Bluetooth: Terputus (dialog sistem)';
            statusText.className = 'font-semibold text-xs text-slate-700';
          }
          if (nameEl) {
            nameEl.textContent = 'Belum terhubung';
            nameEl.className = 'text-xs text-slate-500 font-mono';
          }
          if (settingsDot) settingsDot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400';
          if (settingsStatus) {
            settingsStatus.textContent = 'Belum terhubung (mode dialog browser)';
            settingsStatus.className = 'font-semibold text-xs text-slate-700';
          }
          if (settingsDevice) settingsDevice.textContent = 'Printer bluetooth belum dipasangkan';
          if (noticeEl) noticeEl.textContent = 'Mode fallback aktif: Struk dicetak via dialog browser. Hubungkan printer bluetooth untuk cetak langsung tanpa dialog.';
          if (btnConnect) btnConnect.classList.remove('hidden');
          if (btnDisconnect) btnDisconnect.classList.add('hidden');

          if (headerDot) headerDot.className = 'w-2 h-2 rounded-full bg-rose-500 shrink-0';
          if (headerText) headerText.textContent = 'Hubungkan printer';
          if (headerBadge) {
            headerBadge.className = 'cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition';
            headerBadge.title = 'Printer Bluetooth belum terhubung. Klik untuk menghubungkan.';
          }
        }
      },

      _btWriteChain: Promise.resolve(),

      sendRawBytesToBluetooth(byteArray) {
        // Antrekan setiap pengiriman agar tidak ada dua penulisan GATT bersamaan
        const run = () => this._sendRawBytesNow(byteArray);
        const p = this._btWriteChain.then(run, run);
        this._btWriteChain = p.catch(() => {});
        return p;
      },

      async _sendRawBytesNow(byteArray) {
        const char = this.bluetoothCharacteristic;
        if (!char) {
          throw new Error('Bluetooth printer tidak terhubung');
        }

        const props = char.properties || {};
        const canWriteWithResp = Boolean(props.write && (typeof char.writeValueWithResponse === 'function' || typeof char.writeValue === 'function'));
        const canWriteNoResp = Boolean(props.writeWithoutResponse && typeof char.writeValueWithoutResponse === 'function');

        // Gunakan writeWithResponse sebagai prioritas agar ada handshake/flow-control BLE saat kirim logo biner
        const useWithResp = canWriteWithResp || !canWriteNoResp;
        let chunkSize = useWithResp ? (this._safeBleChunkSize || 40) : 20;
        let sentSincePause = 0;

        for (let i = 0; i < byteArray.length;) {
          const sliceLen = Math.min(chunkSize, byteArray.length - i);
          const chunk = byteArray.slice(i, i + sliceLen);

          try {
            if (useWithResp && typeof char.writeValueWithResponse === 'function') {
              await char.writeValueWithResponse(chunk);
            } else if (!useWithResp && typeof char.writeValueWithoutResponse === 'function') {
              await char.writeValueWithoutResponse(chunk);
            } else if (typeof char.writeValue === 'function') {
              await char.writeValue(chunk);
            } else {
              await char.writeValueWithoutResponse(chunk);
            }
          } catch (writeErr) {
            // Jika printer menolak paket >20 byte atau buffer sempat penuh, turunkan permanen ke 20 byte & coba ulang sekali
            if (chunkSize > 20) {
              chunkSize = 20;
              this._safeBleChunkSize = 20;
              await new Promise(r => setTimeout(r, 80));
              const retryChunk = byteArray.slice(i, i + Math.min(20, byteArray.length - i));
              if (useWithResp && typeof char.writeValueWithResponse === 'function') {
                await char.writeValueWithResponse(retryChunk);
              } else if (!useWithResp && typeof char.writeValueWithoutResponse === 'function') {
                await char.writeValueWithoutResponse(retryChunk);
              } else {
                await char.writeValue(retryChunk);
              }
              i += retryChunk.length;
              sentSincePause += retryChunk.length;
              await new Promise(r => setTimeout(r, 30));
              continue;
            }
            throw writeErr;
          }

          i += sliceLen;
          sentSincePause += sliceLen;

          if (i < byteArray.length) {
            // Beri jeda napas UART ekstra setiap ~800 byte agar printhead sempat mencetak raster logo tanpa overflow
            if (sentSincePause >= 800) {
              sentSincePause = 0;
              await new Promise(r => setTimeout(r, 70));
            } else {
              await new Promise(r => setTimeout(r, useWithResp ? 18 : 26));
            }
          }
        }
      },

      async buildEscPosRasterLogo(base64Data, targetWidth = 260, isPaper80 = false) {
        if (!base64Data) return null;
        return new Promise((resolve) => {
          const img = new Image();
          img.crossOrigin = 'Anonymous';
          img.onload = () => {
            try {
              const maxDots = isPaper80 ? 540 : 320;
              const maxHeight = isPaper80 ? 180 : 130;
              const leftPadBytes = isPaper80 ? 8 : 6; // 6 bytes = 48 dot (aman dari logo BRI)

              let width = img.naturalWidth || img.width;
              let height = img.naturalHeight || img.height;
              if (!width || !height || width <= 0 || height <= 0) {
                return resolve(null);
              }
              const actualTarget = Math.min(targetWidth, maxDots);
              const scale = Math.min(actualTarget / width, maxHeight / height, 1);
              width = Math.max(8, Math.round(width * scale));
              height = Math.max(8, Math.round(height * scale));
              const widthBytes = Math.ceil(width / 8);
              const alignedWidth = widthBytes * 8;

              const canvas = document.createElement('canvas');
              canvas.width = alignedWidth;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, alignedWidth, height);
              ctx.drawImage(img, 0, 0, width, height);

              const imgData = ctx.getImageData(0, 0, alignedWidth, height).data;
              const totalRowBytes = leftPadBytes + widthBytes;
              const xL = totalRowBytes & 0xff;
              const xH = (totalRowBytes >> 8) & 0xff;
              const yL = height & 0xff;
              const yH = (height >> 8) & 0xff;

              // Perintah ESC/POS GS v 0 m xL xH yL yH (Cetak raster biner ke printer thermal)
              const rasterBytes = [0x1D, 0x76, 0x30, 0x00, xL, xH, yL, yH];

              for (let y = 0; y < height; y++) {
                // 1. Padding kosong di kiri (melewati logo BRI)
                for (let p = 0; p < leftPadBytes; p++) {
                  rasterBytes.push(0x00);
                }
                // 2. Data biner piksel logo
                for (let xByte = 0; xByte < widthBytes; xByte++) {
                  let byteVal = 0;
                  for (let bit = 0; bit < 8; bit++) {
                    const x = xByte * 8 + bit;
                    if (x < width) {
                      const idx = (y * alignedWidth + x) * 4;
                      const r = imgData[idx];
                      const g = imgData[idx + 1];
                      const b = imgData[idx + 2];
                      const brightness = (r * 0.299 + g * 0.587 + b * 0.114);
                      if (brightness < 165) {
                        byteVal |= (1 << (7 - bit));
                      }
                    }
                  }
                  rasterBytes.push(byteVal);
                }
              }
              resolve(new Uint8Array(rasterBytes));
            } catch (err) {
              console.warn('Gagal render logo raster:', err);
              resolve(null);
            }
          };
          img.onerror = () => resolve(null);
          img.src = base64Data;
        });
      },

      buildEscPosCustomerReceipt(order, s, logoBytes = null) {
        s = s || this.getSettings();
        const enc = new TextEncoder();
        const buffer = [];

        const append = (bytes) => {
          for (let b of bytes) buffer.push(b);
        };
        const text = (str) => {
          const b = enc.encode(str);
          for (let x of b) buffer.push(x);
        };

        // 5 spasi indentasi kiri agar teks bersih dari watermark BRI pada kertas 58mm
        // Font B (ESC M 1): 36 karakter konten + 5 pad = 41 dari ~42 kolom kertas 58mm (mengisi penuh lebar kertas)
        const pad = s.paperWidth === '80' ? '' : '     ';
        const widthChars = s.paperWidth === '80' ? 48 : 36;
        const lineDivider = pad + '-'.repeat(widthChars) + '\n';
        const doubleDivider = pad + '='.repeat(widthChars) + '\n';

        // Auto word-wrap rata tengah (tidak memotong kata / alamat panjang)
        const centerText = (str) => {
          const clean = String(str || '').trim();
          if (!clean) return '';
          const rawLines = clean.split('\n');
          const outputLines = [];

          rawLines.forEach(raw => {
            const words = raw.trim().split(/\s+/);
            let cur = '';
            words.forEach(w => {
              if (!w) return;
              if ((cur + (cur ? ' ' : '') + w).length <= widthChars) {
                cur = cur + (cur ? ' ' : '') + w;
              } else {
                if (cur) outputLines.push(cur);
                cur = w;
              }
            });
            if (cur) outputLines.push(cur);
          });

          return outputLines.map(line => {
            const leftSp = Math.max(0, Math.floor((widthChars - line.length) / 2));
            return pad + ' '.repeat(leftSp) + line;
          }).join('\n') + '\n';
        };

        // Format ID pesanan ramping agar tidak meluber ke baris baru
        const displayOrderId = order.orderId ? (order.orderId.length > 16 ? ('#' + order.orderId.slice(-12)) : ('#' + order.orderId)) : '#ORD';

        // 1. ESC @ : Init
        append([0x1B, 0x40]);
        // 1b. ESC M 1 : Font B (Hardware condensed, ramping & padat)
        append([0x1B, 0x4D, 0x01]);
        // Pastikan seluruh baris selalu Left-aligned agar konsisten dengan pad margin kiri
        append([0x1B, 0x61, 0x00]);

        // Jeda margin atas agar logo/header tidak terpotong oleh bekas sobekan kertas
        text('\n');

        // Cetak Logo Raster Biner jika ada
        if (logoBytes && logoBytes.length) {
          append(logoBytes);
          text('\n');
        }

        // 2. Header Toko (Rata tengah di area putih, auto wrap)
        if (s.storeName) text(centerText(s.storeName));
        if (s.storeAddress) text(centerText(s.storeAddress));
        if (s.storeContact) text(centerText(s.storeContact));
        text(lineDivider);

        // 3. Left Align
        text(`${pad}No   : ${displayOrderId}\n`);
        text(`${pad}Wkt  : ${order.timestamp || getCurrentTimestampStr()}\n`);
        text(`${pad}Meja : ${order.location || 'Dine In'}\n`);
        text(`${pad}Nama : ${order.customerName || 'Pelanggan'}\n`);
        text(lineDivider);

        // 4. Items List (Smart word-wrap anti-terpotong untuk nama menu panjang)
        (order.items || []).forEach(it => {
          const subtotal = (Number(it.price) || 0) * (Number(it.qty) || 1);
          const subtotalStr = formatRupiah(subtotal);
          const fullLeft = `${it.qty}x ${it.name}`;

          // Jika nama dan harga muat dalam satu baris (<= widthChars):
          if ((fullLeft.length + 1 + subtotalStr.length) <= widthChars) {
            const spaces = ' '.repeat(widthChars - fullLeft.length - subtotalStr.length);
            text(pad + fullLeft + spaces + subtotalStr + '\n');
          } else {
            // Jika nama menu panjang, bungkus per kata agar tidak terpotong hardware printer
            const words = fullLeft.split(/\s+/);
            const nameLines = [];
            let cur = '';
            words.forEach(w => {
              if (!cur) {
                cur = w;
              } else if ((cur + ' ' + w).length <= widthChars) {
                cur += ' ' + w;
              } else {
                nameLines.push(cur);
                cur = '   ' + w; // indent baris lanjutan nama menu
              }
            });
            if (cur) nameLines.push(cur);

            // Cek apakah harga muat di ujung baris terakhir nama menu:
            const lastIdx = nameLines.length - 1;
            const lastLine = nameLines[lastIdx];
            if ((lastLine.length + 1 + subtotalStr.length) <= widthChars) {
              const spaces = ' '.repeat(widthChars - lastLine.length - subtotalStr.length);
              nameLines[lastIdx] = lastLine + spaces + subtotalStr;
            } else {
              // Jika tidak muat, letakkan harga di baris berikutnya rata kanan
              const spaces = ' '.repeat(Math.max(1, widthChars - subtotalStr.length));
              nameLines.push(spaces + subtotalStr);
            }

            nameLines.forEach(l => text(pad + l + '\n'));
          }

          // Format varian & catatan (wrap jika panjang)
          if (it.options) {
            const optStr = '↳ ' + it.options;
            const words = optStr.split(/\s+/);
            let cur = '';
            words.forEach(w => {
              if (!cur) cur = w;
              else if ((cur + ' ' + w).length <= (widthChars - 2)) cur += ' ' + w;
              else { text(pad + '  ' + cur + '\n'); cur = w; }
            });
            if (cur) text(pad + '  ' + cur + '\n');
          }
          if (it.note) {
            const noteStr = '* Note: ' + it.note;
            const words = noteStr.split(/\s+/);
            let cur = '';
            words.forEach(w => {
              if (!cur) cur = w;
              else if ((cur + ' ' + w).length <= (widthChars - 2)) cur += ' ' + w;
              else { text(pad + '  ' + cur + '\n'); cur = w; }
            });
            if (cur) text(pad + '  ' + cur + '\n');
          }
        });

        text(doubleDivider);

        // 5. Total & Diskon
        const fmtLine = (lbl, val) => {
          const sp = ' '.repeat(Math.max(1, widthChars - lbl.length - val.length));
          return pad + lbl + sp + val + '\n';
        };
        if (order.discount && Number(order.discount) > 0) {
          const rawSub = order.subtotal || (Number(order.totalPrice) + Number(order.discount));
          text(fmtLine('Subtotal :', formatRupiah(rawSub)));

          const rawDiscNote = String(order.discountNote || 'Diskon').trim();
          const discLabel = (rawDiscNote.length > 20 ? rawDiscNote.slice(0, 20) : rawDiscNote) + ' :';
          text(fmtLine(discLabel, '-' + formatRupiah(order.discount)));
          text(lineDivider);
        }

        text(fmtLine('TOTAL :', formatRupiah(order.totalPrice)));

        text(`${pad}Metode Bayar : ${order.paymentMethod || 'Tunai'}\n`);
        text(`${pad}Status Bayar : ${order.paymentStatus === 'LUNAS' ? 'LUNAS' : (order.paymentStatus || 'BELUM BAYAR')}\n`);
        const cashGiven = Number(order.cashGiven) || 0;
        const cashChange = Number(order.cashChange) || 0;
        if (String(order.paymentMethod || '').trim().toLowerCase() === 'tunai' && cashGiven > 0) {
          text(fmtLine('Tunai Diterima :', formatRupiah(cashGiven)));
          text(fmtLine('Kembalian :', formatRupiah(cashChange)));
        }
        if (order.note && String(order.note).trim()) {
          text(`${pad}Cat: ${String(order.note).trim()}\n`);
        }
        text(lineDivider);

        // 6. Footer (Rata tengah di area putih)
        if (s.showWifi && s.wifiInfo) text(centerText(s.wifiInfo));
        if (s.footerNote && s.footerNote !== s.wifiInfo) text(centerText(s.footerNote));
        text('\n\n\n\n');

        // Paper Cut
        append([0x1D, 0x56, 0x42, 0x00]);

        return new Uint8Array(buffer);
      },

      buildEscPosBaristaChecker(order, s) {
        s = s || this.getSettings();
        const enc = new TextEncoder();
        const buffer = [];

        const append = (bytes) => {
          for (let b of bytes) buffer.push(b);
        };
        const text = (str) => {
          const b = enc.encode(str);
          for (let x of b) buffer.push(x);
        };

        const pad = s.paperWidth === '80' ? '' : '     ';
        const widthChars = s.paperWidth === '80' ? 48 : 36;
        const lineDivider = pad + '-'.repeat(widthChars) + '\n';
        const doubleDivider = pad + '='.repeat(widthChars) + '\n';

        const centerText = (str) => {
          const clean = String(str || '').trim();
          if (!clean) return '';
          const rawLines = clean.split('\n');
          const outputLines = [];

          rawLines.forEach(raw => {
            const words = raw.trim().split(/\s+/);
            let cur = '';
            words.forEach(w => {
              if (!w) return;
              if ((cur + (cur ? ' ' : '') + w).length <= widthChars) {
                cur = cur + (cur ? ' ' : '') + w;
              } else {
                if (cur) outputLines.push(cur);
                cur = w;
              }
            });
            if (cur) outputLines.push(cur);
          });

          return outputLines.map(line => {
            const leftSp = Math.max(0, Math.floor((widthChars - line.length) / 2));
            return pad + ' '.repeat(leftSp) + line;
          }).join('\n') + '\n';
        };

        const displayOrderId = order.orderId ? (order.orderId.length > 16 ? ('#' + order.orderId.slice(-12)) : ('#' + order.orderId)) : '#ORD';

        // 1. ESC @ : Init
        append([0x1B, 0x40]);
        // 1b. ESC M 1 : Font B (Hardware condensed, ramping & padat)
        append([0x1B, 0x4D, 0x01]);
        append([0x1B, 0x61, 0x00]);

        // Jeda margin atas
        text('\n');

        // 2. Header Barista
        text(centerText('*** CHECKER BARISTA ***'));
        text(centerText(order.location || 'MEJA ??'));
        text(centerText(`No : ${displayOrderId}`));
        text(centerText(`Nama: ${order.customerName || 'Pelanggan'}`));
        text(centerText(`Waktu: ${order.timestamp || getCurrentTimestampStr()}`));
        text(doubleDivider);

        // 3. Items (Left - Smart word-wrap anti-terpotong)
        (order.items || []).forEach(it => {
          append([0x1B, 0x21, 0x10]); // double height
          const rawItem = `[ ${it.qty}x ] ${it.name}`;
          const words = rawItem.split(/\s+/);
          let cur = '';
          words.forEach(w => {
            if (!cur) cur = w;
            else if ((cur + ' ' + w).length <= widthChars) cur += ' ' + w;
            else { text(pad + cur + '\n'); cur = '      ' + w; }
          });
          if (cur) text(pad + cur + '\n');
          append([0x1B, 0x21, 0x00]); // reset
          append([0x1B, 0x4D, 0x01]); // Font B
          if (it.options) text(pad + `  -> ${it.options}\n`);
          if (it.note) text(pad + `  (!) NOTE: ${it.note}\n`);
          text('\n');
        });

        text(lineDivider);
        const totalCups = (order.items || []).reduce((acc, it) => acc + (Number(it.qty) || 1), 0);
        text(centerText(`TOTAL RACIKAN: ${totalCups} CUP/PORSI`));
        text('\n\n\n\n');

        // Paper Cut
        append([0x1D, 0x56, 0x42, 0x00]);

        return new Uint8Array(buffer);
      },

      handleLogoUpload(event) {
        const file = event?.target?.files?.[0];
        if (!file) return;

        if (file.size > 1024 * 1024) {
          showToast('Ukuran logo maksimal 1MB agar tidak membebani memori lokal', 'pink');
          return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
          const base64 = e.target.result;
          localStorage.setItem('CAPTAIN_PRINTER_LOGO', base64);
          this.updateLogoPreview(base64);
          showToast('Logo kedai berhasil diunggah untuk struk thermal', 'emerald');
        };
        reader.readAsDataURL(file);
      },

      removeLogo() {
        localStorage.removeItem('CAPTAIN_PRINTER_LOGO');
        this.updateLogoPreview('');
        const fileInput = document.getElementById('settingLogoFile');
        if (fileInput) fileInput.value = '';
        showToast('Logo struk berhasil dihapus', 'cyan');
      },

      updateLogoPreview(base64) {
        const img = document.getElementById('thermalLogoPreviewImg');
        const placeholder = document.getElementById('thermalLogoPlaceholder');
        if (img && placeholder) {
          if (base64) {
            img.src = base64;
            img.classList.remove('hidden');
            placeholder.classList.add('hidden');
          } else {
            img.src = '';
            img.classList.add('hidden');
            placeholder.classList.remove('hidden');
          }
        }
      },

      async printCustomerReceipt(order) {
        if (!order) return;
        const s = this.getSettings();

        // 1. Direct Web Bluetooth (Zero-Dialog ESC/POS) + Auto-Reconnect jika printer habis standby
        if (!this.bluetoothCharacteristic && this.bluetoothDevice && !this._manualDisconnect) {
          await this.ensureConnected();
        }
        if (this.bluetoothCharacteristic) {
          try {
            showToast('Mencetak struk via Bluetooth...', 'cyan');
            let logoBytes = null;
            if (s.showLogo && s.logoBase64) {
              try {
                logoBytes = await this.buildEscPosRasterLogo(s.logoBase64, 260, s.paperWidth === '80');
              } catch (logoErr) {
                console.warn('Gagal render logo raster:', logoErr);
              }
            }
            const rawBytes = this.buildEscPosCustomerReceipt(order, s, logoBytes);
            await this.sendRawBytesToBluetooth(rawBytes);
            showToast('Struk berhasil dicetak langsung ke printer!', 'emerald');
            return;
          } catch (btErr) {
            console.warn('Gagal cetak direct Bluetooth, beralih ke dialog web:', btErr);
            showToast('Koneksi Bluetooth terputus, membuka dialog cetak browser...', 'pink');
          }
        }

        // 2. Fallback: Dialog cetak sistem standar browser
        const container = document.getElementById('thermalPrintContainer');
        if (!container) return;
        container.className = s.paperWidth === '80' ? 'thermal-80mm' : 'thermal-58mm';
        container.innerHTML = this.buildCustomerReceiptHtml(order, s);
        window.print();
      },

      async printBaristaChecker(order) {
        if (!order) return;
        const s = this.getSettings();

        // 1. Direct Web Bluetooth (Zero-Dialog ESC/POS) + Auto-Reconnect jika printer habis standby
        if (!this.bluetoothCharacteristic && this.bluetoothDevice && !this._manualDisconnect) {
          await this.ensureConnected();
        }
        if (this.bluetoothCharacteristic) {
          try {
            showToast('Mencetak checker bar via Bluetooth...', 'cyan');
            const rawBytes = this.buildEscPosBaristaChecker(order, s);
            await this.sendRawBytesToBluetooth(rawBytes);
            showToast('Tiket bar berhasil dicetak langsung ke printer!', 'emerald');
            return;
          } catch (btErr) {
            console.warn('Gagal cetak direct Bluetooth, beralih ke dialog web:', btErr);
          }
        }

        // 2. Fallback: Dialog cetak sistem standar browser
        const container = document.getElementById('thermalPrintContainer');
        if (!container) return;
        container.className = s.paperWidth === '80' ? 'thermal-80mm' : 'thermal-58mm';
        container.innerHTML = this.buildBaristaCheckerHtml(order, s);
        window.print();
      },

      printCustomerReceiptById(orderId) {
        const order = appState.orders.find(o => String(o.orderId) === String(orderId));
        if (!order) {
          showToast(`Pesanan #${orderId} tidak ditemukan`, 'pink');
          return;
        }
        this.printCustomerReceipt(order);
      },

      printBaristaCheckerById(orderId) {
        const order = appState.orders.find(o => String(o.orderId) === String(orderId));
        if (!order) {
          showToast(`Pesanan #${orderId} tidak ditemukan`, 'pink');
          return;
        }
        this.printBaristaChecker(order);
      },

      async autoPrintCashier(order, options = {}) {
        if (!order) return;
        const s = this.getSettings();
        const force = Boolean(options && options.force);

        if (!s.autoPrintCashier && !force) return;

        // 1. Coba sambung ulang ke Bluetooth jika ada printer yang pernah terdaftar
        if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
          try {
            await this.ensureConnected();
          } catch (_) {}
        }

        // 2. Direct Web Bluetooth (Zero-Dialog ESC/POS)
        if (this.bluetoothCharacteristic) {
          try {
            await this.printCustomerReceipt(order);
            return;
          } catch (btErr) {
            console.warn('Cetak direct Bluetooth kasir gagal:', btErr);
          }
        }

        // 3. Jika Bluetooth belum terhubung: jangan panggil window.print() pada auto-print agar kasir tidak terganggu dialog cetak
        if (force) {
          showToast('Printer Bluetooth belum terhubung. Menyiapkan dialog cetak...', 'amber');
          setTimeout(() => {
            this.printCustomerReceipt(order);
          }, 250);
        } else {
          showToast('Printer Bluetooth belum terhubung. Auto-print dilewati.', 'amber');
        }
      },

      async autoPrintBarista(order, options = {}) {
        if (!order) return;
        const s = this.getSettings();
        const force = Boolean(options && options.force);

        if (!s.autoPrintBarista && !force) return;

        if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
          try {
            await this.ensureConnected();
          } catch (_) {}
        }

        if (this.bluetoothCharacteristic) {
          try {
            await this.printBaristaChecker(order);
          } catch (btErr) {
            console.warn('Cetak direct Bluetooth checker barista gagal:', btErr);
          }
        }
      },

      buildEscPosSettlement(record, s) {
        s = s || this.getSettings();
        const enc = new TextEncoder();
        const buffer = [];
        const append = (bytes) => { for (let b of bytes) buffer.push(b); };
        const text = (str) => {
          const b = enc.encode(str);
          for (let x of b) buffer.push(x);
        };

        const pad = s.paperWidth === '80' ? '' : '     ';
        const widthChars = s.paperWidth === '80' ? 42 : 36;
        const lineDivider = pad + '-'.repeat(widthChars) + '\n';
        const doubleDivider = pad + '='.repeat(widthChars) + '\n';
        const centerText = (str) => {
          const clean = String(str || '').trim();
          if (clean.length >= widthChars) return pad + clean.slice(0, widthChars) + '\n';
          const leftSp = Math.floor((widthChars - clean.length) / 2);
          return pad + ' '.repeat(leftSp) + clean + '\n';
        };

        append([0x1B, 0x40]); // Init
        append([0x1B, 0x61, 0x00]); // Left + manual pad (anti-BRI margin)
        if (s.paperWidth !== '80') append([0x1B, 0x4D, 0x01]); // Font B (9x17) condensed
        text('\n');
        text(centerText(s.storeName || 'CAPTAIN COFFEE'));
        text(centerText('REKAP SETTLEMENT SHIFT'));
        text(doubleDivider);

        text(pad + `Kasir  : ${record.staffName}\n`);
        text(pad + `Waktu  : ${record.shiftDateStr || getCurrentTimestampStr()}\n`);
        text(lineDivider);

        const formatLine = (label, val) => {
          const sp = ' '.repeat(Math.max(1, widthChars - label.length - val.length));
          return pad + label + sp + val + '\n';
        };

        const openingFloat = Number(record.openingFloat !== undefined ? record.openingFloat : 100000);
        text(formatLine('0. Modal Awal Laci', formatRupiah(openingFloat)));
        text(formatLine('1. Total Pemasukan', formatRupiah(record.totalRevenue)));
        text(formatLine('2. Pemasukan Cash', formatRupiah(record.cashSales)));
        text(formatLine('3. Pemasukan QRIS', formatRupiah(record.qrisSales)));
        text(lineDivider);
        text(formatLine('4. Pengeluaran Cash', '-' + formatRupiah(record.cashExpense)));
        text(formatLine('5. Pengeluaran QRIS', '-' + formatRupiah(record.qrisExpense)));
        text(formatLine('6. Total Kasbon', formatRupiah(record.shiftKasbon)));
        text(lineDivider);
        text(formatLine('Target Fisik Laci', formatRupiah(record.targetCash)));
        text(formatLine('7. Fisik Settlement', formatRupiah(record.actualCash)));
        const diffLabel = record.diff === 0 ? 'PAS (Rp 0)' : (record.diff > 0 ? `LEBIH +${formatRupiah(record.diff)}` : `KURANG -${formatRupiah(Math.abs(record.diff))}`);
        text(formatLine('8. Selisih Cash', diffLabel));

        if (record.note) {
          text(lineDivider);
          text(pad + `Catatan: ${record.note}\n`);
        }

        text(doubleDivider);
        text(centerText('Tanda Tangan Kasir,'));
        text('\n\n');
        const cleanStaffName = (record.staffName || 'Kasir').replace(/\s*\([^)]*\)/g, '').trim();
        text(centerText(`( ${cleanStaffName} )`));
        text(centerText('~ CAPTAIN.CO.CH ~'));
        text('\n\n\n\n');
        append([0x1D, 0x56, 0x42, 0x00]); // Cut

        return new Uint8Array(buffer);
      },

      async printSettlementReceipt(record, forceBrowserFallback = true) {
        const s = this.getSettings();
        if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
          try {
            await this.ensureConnected();
          } catch (_) {}
        }
        for (let attempt = 1; attempt <= 2 && this.bluetoothCharacteristic; attempt++) {
          try {
            showToast('Mencetak slip settlement via Bluetooth...', 'cyan');
            const rawBytes = this.buildEscPosSettlement(record, s);
            await this.sendRawBytesToBluetooth(rawBytes);
            showToast('Slip settlement berhasil dicetak!', 'emerald');
            return true;
          } catch (e) {
            console.warn('Gagal cetak Bluetooth settlement (percobaan ' + attempt + '):', e);
            if (attempt === 1) {
              try { await this.ensureConnected(); } catch (_) {}
              await new Promise(r => setTimeout(r, 600));
            }
          }
        }
        if (forceBrowserFallback) {
          showToast('Printer Bluetooth belum terhubung. Menyiapkan slip settlement...', 'amber');
          const container = document.getElementById('thermalPrintContainer');
          if (container) {
            container.className = s.paperWidth === '80' ? 'thermal-80mm' : 'thermal-58mm';
            container.innerHTML = this.buildSettlementReceiptHtml(record, s);
            window.print();
            return true;
          }
        }
        return false;
      },

      async printSettlementDetail(ctx) {
        if (!ctx || !ctx.rec) return;
        const s = this.getSettings();
        const is80 = s.paperWidth === '80';
        const w = is80 ? 48 : 36;
        const pad = is80 ? '' : '     ';
        const div = pad + '-'.repeat(w) + '\n';
        const r = ctx.rec;
        const normPayGroup = (m) => {
          const v = String(m || 'Tunai').trim().toUpperCase();
          if (v === 'TUNAI') return 'Tunai';
          if (v.includes('TRANSFER')) return 'Transfer';
          return 'QRIS';
        };
        const srcLabel = ctx.sourceKind === 'snapshot' ? 'Snapshot' : (ctx.sourceKind === 'active' ? 'Shift Berjalan' : 'Rekonstruksi');
        const shiftSpan = (r.shiftStartStr && r.shiftEndStr) ? `${r.shiftStartStr}-${r.shiftEndStr}` : '-';
        const out = [
          '\n', `${pad}=== DETAIL SETTLEMENT ===\n`,
          `${pad}${r.shiftDateStr || ''}\n`,
          `${pad}Petugas: ${r.staffName || 'Kasir'} (${shiftSpan})\n`,
          `${pad}Sumber : ${srcLabel}\n`,
          div,
          `${pad}ModalAwl: ${formatRupiah(ctx.openingFloat ?? r.openingFloat ?? 0)}\n`,
          `${pad}Omzet   : ${formatRupiah(r.totalRevenue)}\n`,
          `${pad}  Tunai : ${formatRupiah(r.cashSales)}\n`,
          `${pad}  NonTun: ${formatRupiah(r.qrisSales)}\n`,
          `${pad}Kel.Laci: ${formatRupiah(r.cashExpense)}\n`,
          `${pad}Target  : ${formatRupiah(r.targetCash)}\n`,
          `${pad}Fisik   : ${formatRupiah(r.actualCash)}\n`,
          `${pad}Selisih : ${formatRupiah(r.diff)}\n`,
          `${pad}Catatan : ${r.note || '-'}\n`,
          div
        ];

        ['Tunai', 'QRIS', 'Transfer'].forEach(grp => {
          const items = (ctx.sales || []).filter(it => normPayGroup(it.m) === grp);
          if (!items.length) return;
          const sub = items.reduce((acc, it) => acc + (Number(it.a) || 0), 0);
          out.push(`${pad}[OMZET ${grp.toUpperCase()} (${items.length})]\n`);
          items.forEach(it => {
            const nm = String(it.nm || 'Tamu').slice(0, is80 ? 22 : 12);
            const tag = it.k ? '[CCL]' : '';
            out.push(`${pad}${it.t || '--:--'} ${nm}${tag} ${formatRupiah(it.a)}\n`);
          });
          out.push(`${pad}Sub ${grp}: ${formatRupiah(sub)}\n`);
        });

        const drwExp = (ctx.expenses || []).filter(e => e.drw);
        if (drwExp.length) {
          out.push(div, `${pad}[KELUAR LACI (${drwExp.length})]\n`);
          drwExp.forEach(e => {
            const ds = String(e.desc || e.cat || '-').slice(0, is80 ? 24 : 14);
            out.push(`${pad}${e.t || '--:--'} ${ds} ${formatRupiah(e.a)}\n`);
          });
          out.push(`${pad}Sub Laci: ${formatRupiah(drwExp.reduce((a, e) => a + (Number(e.a) || 0), 0))}\n`);
        }
        const nonDrwExp = (ctx.expenses || []).filter(e => !e.drw);
        if (nonDrwExp.length) {
          out.push(`${pad}[EXP NON-LACI (${nonDrwExp.length})]\n`);
          nonDrwExp.forEach(e => {
            const ds = String(e.desc || e.cat || '-').slice(0, is80 ? 24 : 14);
            out.push(`${pad}${e.t || '--:--'} ${ds} ${formatRupiah(e.a)}\n`);
          });
        }
        if ((ctx.kasbon || []).length) {
          out.push(div, `${pad}[KASBON BARU - INFO (${ctx.kasbon.length})]\n`);
          ctx.kasbon.forEach(k => {
            const nm = String(k.nm || 'Tamu').slice(0, is80 ? 22 : 14);
            out.push(`${pad}${k.t || '--:--'} ${nm} ${formatRupiah(k.a)}\n`);
          });
        }
        if (ctx.mismatch && ctx.mismatch.length) {
          out.push(div, `${pad}! Ket: Data rekonstruksi beda\n${pad}  dgn angka resmi tersimpan.\n`);
        }
        out.push(div, '\n\n\n');
        const txt = out.join('');

        if (!this.bluetoothCharacteristic && !this._manualDisconnect) {
          try { await this.ensureConnected(); } catch (_) {}
        }
        if (this.bluetoothCharacteristic) {
          try {
            const initBytes = is80
              ? [0x1B, 0x40, 0x1B, 0x61, 0x00]
              : [0x1B, 0x40, 0x1B, 0x4D, 0x01, 0x1B, 0x61, 0x00];
            await this.sendRawBytesToBluetooth(new Uint8Array([...initBytes, ...new TextEncoder().encode(txt), 0x1D, 0x56, 0x42, 0x00]));
            showToast('Detail settlement tercetak via Bluetooth!', 'emerald');
            return true;
          } catch (_) {
            showToast('Bluetooth gagal, menyiapkan dialog cetak browser...', 'amber');
          }
        }
        const el = document.getElementById('thermalPrintContainer');
        if (el) {
          el.className = is80 ? 'thermal-80mm' : 'thermal-58mm';
          el.innerHTML = `<pre style="margin:0;white-space:pre-wrap">${escapeHtml(txt)}</pre>`;
          window.print();
          return true;
        }
        return false;
      },

      /**
       * FASE 6 EXTENSION: Pemicu Buka Laci Kasir (Cash Drawer RJ11)
       * Mengirim ESC/POS Pulse pin 2 + pin 5 universal ke printer thermal
       */
      async openCashDrawer(options = {}) {
        const isSilent = options.silent === true;
        if (!this.bluetoothCharacteristic && this.bluetoothDevice && !this._manualDisconnect) {
          await this.ensureConnected();
        }
        if (!this.bluetoothCharacteristic) {
          if (!isSilent) {
            const confirmConnect = await KioskDialogEngine.confirm({
              title: 'Hubungkan Printer Bluetooth?',
              message: 'Laci kasir RJ11 terhubung langsung ke printer Bluetooth.\n\nPrinter Bluetooth belum terkoneksi ke aplikasi. Hubungkan sekarang?',
              confirmText: 'Hubungkan Printer',
              cancelText: 'Nanti',
              tone: 'info'
            });
            if (confirmConnect) {
              this.connectBluetooth();
            }
          }
          return false;
        }

        try {
          // Universal RJ11 Drawer Kick Commands:
          // 1. ESC p 0 25 250 (Pin 2 kick: 0x1B, 0x70, 0x00, 0x19, 0xFA)
          // 2. ESC p 1 25 250 (Pin 5 kick: 0x1B, 0x70, 0x01, 0x19, 0xFA)
          // 3. DLE DC4 clone realtime pulse (0x10, 0x14, 0x01, 0x00, 0x05)
          const kickBytes = new Uint8Array([
            0x1B, 0x70, 0x00, 0x19, 0xFA,
            0x1B, 0x70, 0x01, 0x19, 0xFA,
            0x10, 0x14, 0x01, 0x00, 0x05
          ]);
          await this.sendRawBytesToBluetooth(kickBytes);
          if (!isSilent) {
            showToast('Laci kasir berhasil dibuka.', 'emerald');
          }
          return true;
        } catch (err) {
          console.error('Gagal membuka cash drawer via Bluetooth:', err);
          if (!isSilent) {
            showToast('Gagal memicu laci kasir: ' + (err.message || 'Error Bluetooth'), 'pink');
          }
          return false;
        }
      },

      autoOpenCashDrawer() {
        const s = this.getSettings();
        if (s.autoOpenDrawerCash) {
          this.openCashDrawer({ silent: true });
        }
      },

      buildCustomerReceiptHtml(order, s) {
        s = s || this.getSettings();
        const items = order.items || [];
        const isLunas = order.paymentStatus === 'LUNAS';
        const now = new Date();
        const printTime = now.toLocaleDateString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit' }) + ' ' +
          now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

        return `
          <div style="text-align: center; padding: 2px 0;">
            ${(s.showLogo && s.logoBase64) ? `<img src="${s.logoBase64}" class="thermal-logo" alt="Logo" />` : ''}
            ${s.storeName ? `<div style="font-size: 1.05em; font-weight: 800; letter-spacing: 0.3px; margin-bottom: 2px;">${escapeHtml(s.storeName)}</div>` : ''}
            ${s.storeAddress ? `<div style="font-size: 0.82em; margin-top: 1px; color: #111; line-height: 1.3;">${escapeHtml(s.storeAddress).replace(/\n/g, '<br>')}</div>` : ''}
            ${s.storeContact ? `<div style="font-size: 0.8em; margin-top: 1px; color: #333;">${escapeHtml(s.storeContact)}</div>` : ''}
          </div>

          <div class="thermal-divider"></div>

          <div style="font-size: 0.88em; line-height: 1.35;">
            <div style="display: flex; justify-content: space-between;">
              <span>No: <strong>#${escapeHtml(order.orderId)}</strong></span>
              <span><strong>${escapeHtml(order.location || 'Dine In')}</strong></span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Wkt: ${escapeHtml(order.timestamp || printTime)}</span>
              <span>Kasir: ${escapeHtml(appState.activeCrew ? appState.activeCrew.nama : 'Kasir')}</span>
            </div>
            <div>Nama: <strong>${escapeHtml(order.customerName || 'Pelanggan')}</strong></div>
          </div>

          <div class="thermal-divider"></div>

          <!-- Rincian Item -->
          <div style="font-size: 0.9em;">
            ${items.map(it => {
              const subtotal = (Number(it.price) || 0) * (Number(it.qty) || 1);
              return `
                <div style="margin-bottom: 3.5px;">
                  <div style="display: flex; justify-content: space-between; font-weight: bold; gap: 4px;">
                    <span style="flex: 1; min-width: 0; word-break: break-word; overflow-wrap: break-word;">${escapeHtml(it.name)}</span>
                    <span style="white-space: nowrap; flex-shrink: 0;">${formatRupiah(subtotal)}</span>
                  </div>
                  <div style="display: flex; justify-content: space-between; font-size: 0.85em; color: #333;">
                    <span>${it.qty} x ${formatRupiah(it.price)}</span>
                    ${it.options ? `<span>${escapeHtml(it.options)}</span>` : ''}
                  </div>
                  ${it.note ? `<div style="font-size: 0.8em; font-style: italic;">* Note: ${escapeHtml(it.note)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>

          <div class="thermal-double-divider"></div>

          <!-- Total & Pembayaran -->
          <div style="font-size: 0.92em; line-height: 1.4;">
            ${(order.discount && Number(order.discount) > 0) ? `
              <div style="display: flex; justify-content: space-between; font-size: 0.9em; color: #555;">
                <span>Subtotal</span>
                <span>${formatRupiah(order.subtotal || (Number(order.totalPrice) + Number(order.discount)))}</span>
              </div>
              <div style="display: flex; justify-content: space-between; font-size: 0.9em; color: #059669; font-weight: bold;">
                <span>${escapeHtml(order.discountNote || 'Diskon Privilege')}</span>
                <span>-${formatRupiah(order.discount)}</span>
              </div>
            ` : ''}
            <div style="display: flex; justify-content: space-between; font-size: 1.15em; font-weight: 900;">
              <span>TOTAL</span>
              <span>${formatRupiah(order.totalPrice)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin-top: 2px;">
              <span>Metode Bayar</span>
              <strong>${escapeHtml(order.paymentMethod || 'Tunai')}</strong>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Status Bayar</span>
              <strong>${isLunas ? 'LUNAS' : escapeHtml(order.paymentStatus || 'BELUM BAYAR')}</strong>
            </div>
            ${(String(order.paymentMethod || '').trim().toLowerCase() === 'tunai' && Number(order.cashGiven) > 0) ? `
              <div style="display: flex; justify-content: space-between; margin-top: 2px;">
                <span>Tunai Diterima</span>
                <strong>${formatRupiah(order.cashGiven)}</strong>
              </div>
              <div style="display: flex; justify-content: space-between;">
                <span>Kembalian</span>
                <strong>${formatRupiah(Number(order.cashChange) || 0)}</strong>
              </div>
            ` : ''}
            ${(order.note && String(order.note).trim()) ? `
              <div style="margin-top: 3px; font-size: 0.85em; font-style: italic;">Cat: ${escapeHtml(order.note)}</div>
            ` : ''}
          </div>

          <div class="thermal-divider"></div>

          <!-- Wi-Fi & Footer -->
          <div style="text-align: center; font-size: 0.82em; margin-top: 4px; line-height: 1.35;">
            ${(s.showWifi && s.wifiInfo) ? `<div style="font-weight: bold; margin-bottom: 2px;">${escapeHtml(s.wifiInfo).replace(/\n/g, '<br>')}</div>` : ''}
            ${(s.footerNote && s.footerNote !== s.wifiInfo) ? `<div>${escapeHtml(s.footerNote).replace(/\n/g, '<br>')}</div>` : ''}
          </div>
          <div style="height: 14mm;"></div>
        `;
      },

      buildBaristaCheckerHtml(order, s) {
        s = s || this.getSettings();
        const items = order.items || [];
        const now = new Date();
        const printTime = now.toLocaleDateString('id-ID', { year: 'numeric', month: '2-digit', day: '2-digit' }) + ' ' +
          now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

        return `
          <div style="text-align: center; padding: 2px;">
            <div style="font-size: 1.1em; font-weight: 900; letter-spacing: 1px; border: 2px solid #000; padding: 2px 0;">
              *** CHECKER BARISTA ***
            </div>
            <div style="font-size: 1.85em; font-weight: 900; margin: 6px 0 2px 0; text-transform: uppercase;">
              ${escapeHtml(order.location || 'MEJA ??')}
            </div>
            <div style="font-size: 0.95em; font-weight: bold;">
              #${escapeHtml(order.orderId)} • Nama: ${escapeHtml(order.customerName || 'Pelanggan')}
            </div>
            <div style="font-size: 0.8em; color: #333;">Waktu Masuk: ${escapeHtml(order.timestamp || printTime)}</div>
          </div>

          <div class="thermal-double-divider"></div>

          <!-- Daftar Menu Seduh Barista -->
          <div style="font-size: 1.05em; line-height: 1.3;">
            ${items.map((it) => `
              <div style="margin-bottom: 8px; padding-bottom: 4px; border-bottom: 1px dashed #777;">
                <div style="font-size: 1.25em; font-weight: 900;">
                  [ ${it.qty}x ] ${escapeHtml(it.name)}
                </div>
                ${it.options ? `<div style="font-size: 0.9em; font-weight: bold; margin-left: 10px;">➔ ${escapeHtml(it.options)}</div>` : ''}
                ${it.note ? `<div style="font-size: 0.95em; font-weight: 900; background: #000; color: #fff; padding: 1px 4px; margin-top: 2px; border-radius: 2px; display: inline-block;">(!) NOTE: ${escapeHtml(it.note)}</div>` : ''}
              </div>
            `).join('')}
          </div>

          <div class="thermal-divider"></div>
          <div style="text-align: center; font-size: 0.85em; font-weight: bold;">
            TOTAL MENU: ${items.reduce((s, it) => s + (Number(it.qty) || 1), 0)} CUP/PORSI
          </div>
          <div style="height: 14mm;"></div>
        `;
      },

      buildSettlementReceiptHtml(record, s) {
        s = s || this.getSettings();
        const diff = Number(record.diff) || 0;
        const diffLabel = diff === 0 ? 'PAS (Rp 0)' : (diff > 0 ? `LEBIH +${formatRupiah(diff)}` : `KURANG -${formatRupiah(Math.abs(diff))}`);
        return `
          <div style="text-align: center; padding: 2px;">
            ${(s.showLogo && s.logoBase64) ? `<img src="${s.logoBase64}" class="thermal-logo" alt="Logo" />` : ''}
            <div style="font-size: 1.15em; font-weight: 900; letter-spacing: 1px; text-transform: uppercase;">${escapeHtml(s.storeName || 'CAPTAIN COFFEE')}</div>
            <div style="font-size: 0.9em; font-weight: bold; margin-top: 2px;">REKAP SETTLEMENT SHIFT</div>
            ${s.storeAddress ? `<div style="font-size: 0.8em; margin-top: 1px;">${escapeHtml(s.storeAddress)}</div>` : ''}
          </div>

          <div class="thermal-double-divider"></div>

          <div style="font-size: 0.88em; line-height: 1.4;">
            <div style="display: flex; justify-content: space-between;">
              <span>Kasir:</span>
              <strong>${escapeHtml(record.staffName || 'Kasir')}</strong>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Waktu:</span>
              <span>${escapeHtml(record.shiftDateStr || record.timestamp || '')}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Shift:</span>
              <span>${escapeHtml(record.shiftStartStr || '')} - ${escapeHtml(record.shiftEndStr || '')}</span>
            </div>
          </div>

          <div class="thermal-divider"></div>

          <div style="font-size: 0.88em; line-height: 1.45;">
            <div style="display: flex; justify-content: space-between; color: #333;">
              <span>0. Modal Awal Laci Shift</span>
              <span>${formatRupiah(record.openingFloat !== undefined ? record.openingFloat : 100000)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: bold;">
              <span>1. Total Pemasukan Shift</span>
              <span>${formatRupiah(record.totalRevenue || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; padding-left: 8px; color: #333;">
              <span>2. Pemasukan Cash (Tunai)</span>
              <span>${formatRupiah(record.cashSales || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; padding-left: 8px; color: #333;">
              <span>3. Pemasukan QRIS</span>
              <span>${formatRupiah(record.qrisSales || 0)}</span>
            </div>

            <div class="thermal-divider" style="margin: 4px 0;"></div>

            <div style="display: flex; justify-content: space-between;">
              <span>4. Pengeluaran Cash (Laci)</span>
              <span>-${formatRupiah(record.cashExpense || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>5. Pengeluaran QRIS</span>
              <span>-${formatRupiah(record.qrisExpense || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>6. Total Kasbon / Open Tab</span>
              <span>${formatRupiah(record.shiftKasbon || 0)}</span>
            </div>

            <div class="thermal-divider" style="margin: 4px 0;"></div>

            <div style="display: flex; justify-content: space-between; font-weight: bold;">
              <span>Target Fisik Kas Laci</span>
              <span>${formatRupiah(record.targetCash || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 1.05em;">
              <span>7. Fisik Kas di-Settlement</span>
              <span>${formatRupiah(record.actualCash || 0)}</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-weight: bold;">
              <span>8. Selisih Kas</span>
              <span>${escapeHtml(diffLabel)}</span>
            </div>

            ${record.note ? `
              <div class="thermal-divider" style="margin: 4px 0;"></div>
              <div style="font-size: 0.85em; font-style: italic;">
                Catatan: "${escapeHtml(record.note)}"
              </div>
            ` : ''}
          </div>

          <div class="thermal-double-divider"></div>

          <div style="text-align: center; font-size: 0.82em; margin-top: 6px; line-height: 1.4;">
            <div>Tanda Tangan Kasir,</div>
            <div style="height: 12mm;"></div>
            <div>( ${escapeHtml((record.staffName || 'Kasir').replace(/\s*\([^)]*\)/g, '').trim())} )</div>
            <div style="font-size: 0.75em; margin-top: 6px; color: #444;">~ CAPTAIN.CO.CH ~</div>
          </div>
          <div style="height: 14mm;"></div>
        `;
      },

      testPrintReceipt() {
        const dummyOrder = {
          orderId: 'TES-' + Math.floor(100 + Math.random() * 900),
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          location: 'Meja 04',
          customerName: 'Kapten Haryo (Uji Coba)',
          items: [
            { name: 'Es Kopi Susu Sejawat', qty: 2, price: 18000, options: 'Dingin • Normal Sugar', note: 'Less sweet' },
            { name: 'V60 Specialty Gayo', qty: 1, price: 25000, options: 'Panas • Rasio 1:15', note: '' },
            { name: 'Mix Platter Cireng & Fries', qty: 1, price: 20000, options: '', note: 'Saus dipisah' }
          ],
          totalPrice: 81000,
          paymentMethod: 'QRIS',
          paymentStatus: 'LUNAS'
        };
        this.printCustomerReceipt(dummyOrder);
      },

      testPrintChecker() {
        const dummyOrder = {
          orderId: 'TES-' + Math.floor(100 + Math.random() * 900),
          timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
          location: 'Meja 04',
          customerName: 'Kapten Haryo (Uji Coba)',
          items: [
            { name: 'Es Kopi Susu Sejawat', qty: 2, price: 18000, options: 'Dingin • Less Sweet', note: 'Es 120g' },
            { name: 'V60 Specialty Gayo', qty: 1, price: 25000, options: 'Panas • 92°C', note: 'Gilingan medium-fine' }
          ],
          totalPrice: 61000,
          paymentMethod: 'Tunai',
          paymentStatus: 'LUNAS'
        };
        this.printBaristaChecker(dummyOrder);
      }
    };


    // =========================================================================
    // FITUR 4: AI VOICE ANNOUNCER BAHASA INDONESIA (WEB SPEECH SYNTHESIS)
    // =========================================================================
    const VoiceAnnouncerEngine = {
      STORAGE_KEY: 'CAPTAIN_VOICE_TTS',
      enabled: false,
      _initialized: false,

      restorePrefUI() {
        try {
          const saved = localStorage.getItem(this.STORAGE_KEY);
          this.enabled = (saved === '1');
        } catch (e) {}
        this.updateUI();
      },

      init() {
        if (this._initialized) return;
        this._initialized = true;
        this.restorePrefUI();
        try {
          if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
        } catch (e) {}
      },

      toggle() {
        if (!this._initialized) this.init();
        triggerHaptic(18);
        this.enabled = !this.enabled;
        try {
          localStorage.setItem(this.STORAGE_KEY, this.enabled ? '1' : '0');
        } catch (e) {}
        this.updateUI();
        if (this.enabled) {
          showToast('Suara pengumuman barista diaktifkan.', 'cyan');
          this.speak('Asisten suara Captain Coffee aktif.');
        } else {
          try {
            if ('speechSynthesis' in window) window.speechSynthesis.cancel();
          } catch (e) {}
          showToast('Suara pengumuman barista dinonaktifkan.', 'navy');
        }
      },

      updateUI() {
        const btn = document.getElementById('btnVoiceToggle');
        const icon = document.getElementById('voiceIcon');
        const label = document.getElementById('voiceToggleLabel');
        if (icon) icon.innerHTML = this.enabled ? uiIcon('volume', 'ic-sm') : uiIcon('volume-off', 'ic-sm');
        if (label) label.textContent = this.enabled ? 'Suara robot: Aktif' : 'Suara robot: Mati';
        if (btn) {
          btn.className = this.enabled
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold transition shrink-0'
            : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-medium transition shrink-0';
        }
      },

      speak(text) {
        if (!this._initialized) this.init();
        if (!this.enabled || !audioEnabled) return;
        try {
          if (!('speechSynthesis' in window)) return;
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = 'id-ID';
          utterance.rate = 1.03;
          utterance.pitch = 1.0;
          const voices = window.speechSynthesis.getVoices() || [];
          const indoVoice = voices.find(v => /id[-_]ID|indones/i.test(v.lang) || /indones/i.test(v.name));
          if (indoVoice) utterance.voice = indoVoice;
          window.speechSynthesis.speak(utterance);
        } catch (e) {}
      }
    };
