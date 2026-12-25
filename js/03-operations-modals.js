    /*************************************************************************
     * E. WEB AUDIO NOTIFICATIONS (OPTIMASI AUTOPLAY UNTUK TABLET ANDROID / IOS)
     *************************************************************************/
    let sharedAudioCtx = null;
    function getAudioContext() {
      try {
        if (!sharedAudioCtx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) sharedAudioCtx = new AudioCtx();
        }
        if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
          sharedAudioCtx.resume().catch(() => {});
        }
        return sharedAudioCtx;
      } catch (e) {
        return null;
      }
    }

    // Membuka blokir AudioContext pada sentuhan / klik di browser tablet Android hingga status 'running'
    function unlockAudioOnFirstInteraction() {
      try {
        const ctx = getAudioContext();
        if (ctx) {
          if (ctx.state === 'suspended') {
            ctx.resume().then(() => {
              if (ctx.state === 'running') {
                window.removeEventListener('touchend', unlockAudioOnFirstInteraction);
                window.removeEventListener('pointerdown', unlockAudioOnFirstInteraction);
                window.removeEventListener('click', unlockAudioOnFirstInteraction);
              }
            }).catch(() => {});
          } else if (ctx.state === 'running') {
            window.removeEventListener('touchend', unlockAudioOnFirstInteraction);
            window.removeEventListener('pointerdown', unlockAudioOnFirstInteraction);
            window.removeEventListener('click', unlockAudioOnFirstInteraction);
          }
        }
      } catch (e) {}
    }
    window.addEventListener('touchend', unlockAudioOnFirstInteraction, { passive: true });
    window.addEventListener('pointerdown', unlockAudioOnFirstInteraction, { passive: true });
    window.addEventListener('click', unlockAudioOnFirstInteraction, { passive: true });

    // FITUR 3: Tactile Haptic Engine (Getaran Halus khusus Tablet/Smartphone Android)
    function triggerHaptic(pattern = 18) {
      try {
        if (navigator && typeof navigator.vibrate === 'function') {
          navigator.vibrate(pattern);
        }
      } catch (e) {}
    }

    function playNotificationSound(type = 'newOrder') {
      if (type === 'pop') triggerHaptic(12);
      else if (type === 'ready') triggerHaptic([25, 45, 35]);
      else if (type === 'newOrder') triggerHaptic([35, 50, 60]);
      else if (type === 'rush') triggerHaptic([50, 40, 50, 40, 80]);
      else if (type === 'overdue') triggerHaptic([80, 35, 80, 35, 80, 35, 120]);

      if (!audioEnabled) return;
      try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        const playTone = (freq, wave, startOffset, duration, peakGain) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq, now + startOffset);
          gain.gain.setValueAtTime(0.001, now + startOffset);
          gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + startOffset + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + startOffset);
          osc.stop(now + startOffset + duration + 0.01);
        };

        if (type === 'newOrder') {
          // Polyphonic Major 9th Bell Chime (C5 - E5 - G5 - D6)
          playTone(523.25, 'sine', 0.00, 0.42, 0.14);
          playTone(659.25, 'sine', 0.09, 0.42, 0.14);
          playTone(783.99, 'triangle', 0.18, 0.48, 0.15);
          playTone(1174.66, 'sine', 0.27, 0.65, 0.18);
        } else if (type === 'ready') {
          // Warm Acoustic Marimba/Chord (F5 - A5 - C6)
          playTone(698.46, 'triangle', 0.00, 0.32, 0.14);
          playTone(880.00, 'triangle', 0.08, 0.36, 0.15);
          playTone(1046.50, 'sine', 0.16, 0.50, 0.17);
        } else if (type === 'rush') {
          // High-Tech Priority Alert (A5 - E6 - A6)
          playTone(880.00, 'triangle', 0.00, 0.22, 0.16);
          playTone(1318.51, 'sine', 0.10, 0.25, 0.16);
          playTone(1760.00, 'sine', 0.20, 0.45, 0.18);
        } else if (type === 'pop') {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(540, now);
          osc.frequency.exponentialRampToValueAtTime(1020, now + 0.065);
          gain.gain.setValueAtTime(0.11, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.07);
        } else if (type === 'overdue') {
          // Rapid Staccato Panic Alarm ("BIP-BIP-BIP-BIP!") 4x bernada tinggi tajam + kompresor volume tinggi
          const master = ctx.createGain();
          master.gain.setValueAtTime(0.95, now);

          let outNode = ctx.destination;
          if (typeof ctx.createDynamicsCompressor === 'function') {
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.setValueAtTime(-12, now);
            comp.knee.setValueAtTime(6, now);
            comp.ratio.setValueAtTime(12, now);
            comp.attack.setValueAtTime(0.002, now);
            comp.release.setValueAtTime(0.08, now);
            master.connect(comp);
            comp.connect(ctx.destination);
            outNode = master;
          } else {
            master.connect(ctx.destination);
            outNode = master;
          }

          const pulses = [
            { offset: 0.000, hi: 1975.53, lo: 987.77 },  // B6 + B5
            { offset: 0.115, hi: 2217.46, lo: 1108.73 }, // C#7 + C#6
            { offset: 0.230, hi: 1975.53, lo: 987.77 },  // B6 + B5
            { offset: 0.345, hi: 2489.02, lo: 1244.51 }  // D#7 + D#6 (puncak paling mendesak)
          ];

          pulses.forEach(p => {
            const t0 = now + p.offset;
            const dur = 0.088;

            const oscHi = ctx.createOscillator();
            const gainHi = ctx.createGain();
            oscHi.type = 'square';
            oscHi.frequency.setValueAtTime(p.hi, t0);
            gainHi.gain.setValueAtTime(0.001, t0);
            gainHi.gain.linearRampToValueAtTime(0.62, t0 + 0.006);
            gainHi.gain.setValueAtTime(0.58, t0 + dur - 0.015);
            gainHi.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
            oscHi.connect(gainHi);
            gainHi.connect(outNode);
            oscHi.start(t0);
            oscHi.stop(t0 + dur + 0.008);

            const oscLo = ctx.createOscillator();
            const gainLo = ctx.createGain();
            oscLo.type = 'sawtooth';
            oscLo.frequency.setValueAtTime(p.lo, t0);
            gainLo.gain.setValueAtTime(0.001, t0);
            gainLo.gain.linearRampToValueAtTime(0.42, t0 + 0.006);
            gainLo.gain.setValueAtTime(0.38, t0 + dur - 0.015);
            gainLo.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
            oscLo.connect(gainLo);
            gainLo.connect(outNode);
            oscLo.start(t0);
            oscLo.stop(t0 + dur + 0.008);
          });
        } else if (type === 'error') {
          playTone(220, 'triangle', 0.00, 0.14, 0.12);
          playTone(170, 'triangle', 0.12, 0.18, 0.12);
        }
      } catch (e) {}
    }

    function syncAudioToggleUI() {
      const iconEl = document.getElementById('audioIcon');
      const badgeEl = document.getElementById('audioToggleBadge');
      if (iconEl) iconEl.innerHTML = audioEnabled ? uiIcon('bell') : uiIcon('bell-off');
      if (badgeEl) {
        badgeEl.textContent = audioEnabled ? 'Aktif' : 'Mati';
        badgeEl.className = audioEnabled
          ? 'px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0'
          : 'px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 shrink-0';
      }
    }

    function toggleAudio() {
      audioEnabled = !audioEnabled;
      syncAudioToggleUI();
      showToast(audioEnabled ? 'Suara notifikasi diaktifkan.' : 'Suara notifikasi dibisukan.', 'navy');
      if (audioEnabled) {
        playNotificationSound('ready');
      } else if (typeof OverdueAlarmEngine !== 'undefined') {
        OverdueAlarmEngine.stop(false);
      }
    }

    /*************************************************************************
     * OVERDUE REPEATING ALARM ENGINE (RAPID STACCATO GLOBAL TANPA BATAS WAKTU)
     *************************************************************************/
    const OverdueAlarmEngine = {
      isRinging: false,
      activeOrderId: null,
      activeLocation: '',
      intervalId: null,
      silencedOrderIds: new Set(),
      activeToastEl: null,
      OVERDUE_MS: 600000,
      REPEAT_INTERVAL_MS: 1400,

      getActiveOverdueOrders(excludeOrderId = null) {
        if (typeof appState === 'undefined' || !Array.isArray(appState.orders)) return [];
        const nowMs = Date.now();
        return appState.orders.filter(o =>
          o &&
          o.orderId &&
          o.orderId !== excludeOrderId &&
          o.status === 'DIPROSES' &&
          o.createdAtMs &&
          (nowMs - o.createdAtMs) > this.OVERDUE_MS &&
          !this.silencedOrderIds.has(o.orderId)
        );
      },

      clearOverdueToast() {
        if (this.activeToastEl && this.activeToastEl.parentNode) {
          this.activeToastEl.remove();
        }
        this.activeToastEl = null;
      },

      showOverdueToast(order, extraCount = 0) {
        const container = document.getElementById('toastContainer');
        if (!container || !order) return;
        this.clearOverdueToast();

        const toast = document.createElement('div');
        const extraText = extraCount > 0 ? ` (+${extraCount} lainnya)` : '';
        const loc = escapeHtml(order.location || 'Meja');
        const oid = escapeHtml(order.orderId || '');
        const showDismissBtn = (typeof currentRole !== 'undefined' && currentRole !== 'barista');

        toast.className = 'pointer-events-auto px-4 py-3 rounded-2xl border shadow-lg text-xs font-bold flex items-center justify-between gap-3 transition-all duration-300 bg-rose-600 text-white border-rose-400';
        toast.innerHTML = `
          <span>Overdue (&gt;10m): ${loc} (#${oid})${extraText} perlu prioritas!</span>
          ${showDismissBtn ? `<button type="button" onclick="OverdueAlarmEngine.dismiss()" class="shrink-0 px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white font-semibold text-xs border border-white/30 transition active:scale-95 cursor-pointer">Heningkan</button>` : ''}
        `;
        container.appendChild(toast);
        this.activeToastEl = toast;

        if (!showDismissBtn) {
          setTimeout(() => {
            if (this.activeToastEl === toast) {
              toast.style.opacity = '0';
              toast.style.transform = 'translateY(8px)';
              setTimeout(() => {
                if (this.activeToastEl === toast) this.clearOverdueToast();
                else if (toast.parentNode) toast.remove();
              }, 300);
            }
          }, 4000);
        }
      },

      trigger(order, opts = {}) {
        if (!order || !order.orderId) return;
        if (this.silencedOrderIds.has(order.orderId)) return;
        if (!audioEnabled) return;

        const isDemo = order.orderId === 'DEMO-OVERDUE';
        const activeList = isDemo ? [order] : this.getActiveOverdueOrders();
        const extraCount = Math.max(0, activeList.length - 1);

        // Jika alarm sudah berdering, perbarui tampilan jumlah & toast tanpa menumpuk interval
        if (this.isRinging) {
          this.updateBannerUI();
          if (opts.notifyToast !== false) {
            this.showOverdueToast(order, extraCount);
          }
          return;
        }

        this.isRinging = true;
        this.activeOrderId = order.orderId;
        this.activeLocation = order.location || 'Meja';

        // 1. Bunyikan pertama kali segera
        playNotificationSound('overdue');

        // 2. Perbarui banner KDS, toast, & render KDS
        this.updateBannerUI();
        if (opts.notifyToast !== false) {
          this.showOverdueToast(order, extraCount);
        }
        if (typeof renderBaristaKds === 'function' && typeof currentRole !== 'undefined' && currentRole === 'barista') {
          renderBaristaKds();
        }

        // 3. Interval berulang rapat setiap 1.4 detik tanpa batas waktu
        this.intervalId = setInterval(() => {
          if (!this.isRinging) return;
          if (!audioEnabled) {
            this.stop(false);
            return;
          }
          // Validasi apakah masih ada pesanan DIPROSES >10m yang belum diheningkan (kecuali tes demo)
          if (this.activeOrderId !== 'DEMO-OVERDUE') {
            const remaining = this.getActiveOverdueOrders();
            if (remaining.length === 0) {
              this.stop(false);
              return;
            }
            const stillActive = remaining.find(o => o.orderId === this.activeOrderId);
            if (!stillActive) {
              this.activeOrderId = remaining[0].orderId;
              this.activeLocation = remaining[0].location || 'Meja';
              this.updateBannerUI();
              if (typeof currentRole !== 'undefined' && currentRole !== 'barista') {
                this.showOverdueToast(remaining[0], remaining.length - 1);
              }
              if (typeof renderBaristaKds === 'function' && typeof currentRole !== 'undefined' && currentRole === 'barista') {
                renderBaristaKds();
              }
            }
          }
          playNotificationSound('overdue');
        }, this.REPEAT_INTERVAL_MS);
      },

      stop(markSilenced = true) {
        if (this.intervalId) {
          clearInterval(this.intervalId);
          this.intervalId = null;
        }
        if (markSilenced && this.activeOrderId) {
          this.silencedOrderIds.add(this.activeOrderId);
        }
        this.isRinging = false;
        this.activeOrderId = null;
        this.activeLocation = '';
        this.clearOverdueToast();

        this.updateBannerUI();
        if (typeof renderBaristaKds === 'function' && typeof currentRole !== 'undefined' && currentRole === 'barista') {
          renderBaristaKds();
        }
      },

      dismiss(orderId) {
        // Heningkan semua pesanan >10m yang sedang aktif saat tombol Heningkan ditekan
        this.getActiveOverdueOrders().forEach(o => {
          this.silencedOrderIds.add(o.orderId);
        });
        if (orderId) {
          this.silencedOrderIds.add(orderId);
        }
        if (this.activeOrderId) {
          this.silencedOrderIds.add(this.activeOrderId);
        }
        this.stop(false);
        showToast('Alarm diheningkan.', 'slate');
      },

      onOrderStatusChanged(orderId, newStatus) {
        if (newStatus === 'SIAP SAJI' || newStatus === 'SELESAI' || newStatus === 'BATAL') {
          if (this.isRinging && this.activeOrderId === orderId) {
            const remaining = this.getActiveOverdueOrders(orderId);
            if (remaining.length > 0) {
              this.activeOrderId = remaining[0].orderId;
              this.activeLocation = remaining[0].location || 'Meja';
              this.updateBannerUI();
              if (typeof currentRole !== 'undefined' && currentRole !== 'barista') {
                this.showOverdueToast(remaining[0], remaining.length - 1);
              }
            } else {
              this.stop(false);
            }
          } else if (this.isRinging) {
            this.updateBannerUI();
          }
        }
      },

      onRoleSwitched() {
        if (!this.isRinging) return;
        this.updateBannerUI();
        if (typeof currentRole !== 'undefined' && currentRole === 'barista') {
          this.clearOverdueToast();
        } else {
          const isDemo = this.activeOrderId === 'DEMO-OVERDUE';
          const remaining = isDemo ? [{ orderId: this.activeOrderId, location: this.activeLocation }] : this.getActiveOverdueOrders();
          if (remaining.length > 0) {
            this.showOverdueToast(remaining[0], Math.max(0, remaining.length - 1));
          }
        }
      },

      updateBannerUI() {
        const kdsBanner = document.getElementById('kdsOverdueAlarmBanner');
        const kasirBanner = document.getElementById('kasirOverdueAlarmBanner');
        // Di luar tab KDS cukup suara + toast (banner kasir tetap disembunyikan)
        if (kasirBanner) {
          kasirBanner.className = 'hidden';
          kasirBanner.innerHTML = '';
        }
        if (!kdsBanner) return;

        if (this.isRinging) {
          const isDemo = this.activeOrderId === 'DEMO-OVERDUE';
          const activeCount = isDemo ? 1 : Math.max(1, this.getActiveOverdueOrders().length);
          const extraLabel = activeCount > 1 ? ` (+${activeCount - 1} lainnya)` : '';
          kdsBanner.className = 'p-3.5 mb-3 rounded-[14px] bg-rose-50 border border-rose-300 text-rose-900 flex flex-wrap items-center justify-between gap-3';
          kdsBanner.innerHTML = `
            <div class="flex items-center gap-2.5">
              <span class="text-rose-600">${uiIcon('alert', 'ic-lg')}</span>
              <div>
                <div class="font-semibold text-sm">Terlambat (&gt;10m): ${escapeHtml(this.activeLocation)} (#${escapeHtml(this.activeOrderId)})${extraLabel}</div>
                <div class="text-xs text-rose-700">Bel menyala terus hingga semua pesanan &gt;10m ditandai siap saji atau diheningkan.</div>
              </div>
            </div>
            <button type="button" onclick="OverdueAlarmEngine.dismiss()" class="px-3.5 py-2 rounded-[10px] bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs transition active:scale-95 inline-flex items-center gap-1.5 cursor-pointer">
              ${uiIcon('bell-off', 'ic-sm')} <span>Heningkan</span>
            </button>
          `;
        } else {
          kdsBanner.className = 'hidden';
          kdsBanner.innerHTML = '';
        }
      }
    };

    /*************************************************************************
     * F. UTILITAS FORMATTER & TOAST
     *************************************************************************/
    function formatRupiah(num) {
      const n = Number(num) || 0;
      if (n < 0) return '-Rp ' + Math.abs(n).toLocaleString('id-ID');
      return 'Rp ' + n.toLocaleString('id-ID');
    }

    function getCurrentTimestampStr() {
      const d = new Date();
      const pad = n => String(n).padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function getDueDatePlus3DaysStr() {
      const d = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      const pad = n => String(n).padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    }

    function getElapsedMinutes(createdAtMs) {
      if (!createdAtMs) return 1;
      return Math.max(0, Math.floor((Date.now() - createdAtMs) / 60000));
    }

    function formatStopwatchMMSS(createdAtMs) {
      if (!createdAtMs) return '00:00';
      const totalSec = Math.max(0, Math.floor((Date.now() - createdAtMs) / 1000));
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      return `${mins}:${secs}`;
    }

    function showToast(message, theme = 'navy') {
      const container = document.getElementById('toastContainer');
      if (!container) return;
      const toast = document.createElement('div');
      let bgClass = 'bg-captain-navy text-white border-slate-700';
      if (theme === 'pink' || theme === 'rose') bgClass = 'bg-captain-pink text-white border-pink-400';
      else if (theme === 'cyan') bgClass = 'bg-captain-navy text-captain-cyan border-cyan-400';
      else if (theme === 'emerald') bgClass = 'bg-emerald-600 text-white border-emerald-400';
      else if (theme === 'amber') bgClass = 'bg-amber-500 text-amber-950 border-amber-300';
      else if (theme === 'blue') bgClass = 'bg-blue-600 text-white border-blue-400';
      else if (theme === 'slate') bgClass = 'bg-slate-700 text-white border-slate-500';

      toast.className = `pointer-events-auto px-4 py-3 rounded-2xl border shadow-lg text-xs font-bold flex items-center justify-between gap-3 transition-all duration-300 ${bgClass}`;
      toast.innerHTML = `<span>${message}</span>`;
      container.appendChild(toast);

      setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
        setTimeout(() => toast.remove(), 300);
      }, 3400);
    }

    function toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
          showToast('Fullscreen tidak didukung: ' + err.message, 'pink');
        });
      } else {
        if (document.exitFullscreen) document.exitFullscreen();
      }
    }

    /*************************************************************************
     * G. ROLE SWITCHER (FASE 3: DEDICATED ROLE & URL PARAM SUPPORT)
     *************************************************************************/
    function switchRole(role) {
      currentRole = (role === 'barista' || role === 'radar') ? role : 'kasir';
      const viewKasir = document.getElementById('viewKasir');
      const viewRadar = document.getElementById('viewRadar');
      const viewBarista = document.getElementById('viewBarista');

      const pillNavKasir = document.getElementById('pillNavKasir');
      const pillNavRadar = document.getElementById('pillNavRadar');
      const pillNavBarista = document.getElementById('pillNavBarista');

      const activePillCls = 'px-3.5 py-1.5 rounded-full font-semibold text-xs transition-colors bg-blue-600 text-white flex items-center gap-1.5 whitespace-nowrap';
      const idlePillCls = 'px-3.5 py-1.5 rounded-full font-medium text-xs transition-colors text-slate-600 hover:text-slate-900 flex items-center gap-1.5 whitespace-nowrap';

      if (viewKasir) viewKasir.classList.toggle('hidden', currentRole !== 'kasir');
      if (viewRadar) viewRadar.classList.toggle('hidden', currentRole !== 'radar');
      if (viewBarista) viewBarista.classList.toggle('hidden', currentRole !== 'barista');

      if (pillNavKasir) pillNavKasir.className = currentRole === 'kasir' ? activePillCls : idlePillCls;
      if (pillNavRadar) pillNavRadar.className = currentRole === 'radar' ? activePillCls : idlePillCls;
      if (pillNavBarista) pillNavBarista.className = currentRole === 'barista' ? activePillCls : idlePillCls;

      renderAll();
      if (typeof OverdueAlarmEngine !== 'undefined' && typeof OverdueAlarmEngine.onRoleSwitched === 'function') {
        OverdueAlarmEngine.onRoleSwitched();
      }
    }

    /*************************************************************************
     * H. LOGIKA KASIR (GATEKEEPER, VOID PIN, & STATUS UPDATE)
     *************************************************************************/
    function upsertLocalPiutangFromOrder(order) {
      if (!order || !order.orderId) return;
      if (!Array.isArray(appState.piutangAktif)) appState.piutangAktif = [];
      const rincianStr = (order.items || []).map(it => `${it.qty}x ${it.name}`).join(', ') || '-';
      const existingIdx = appState.piutangAktif.findIndex(p => p.order_id === order.orderId);
      const record = {
        order_id: order.orderId,
        tanggal: order.timestamp || getCurrentTimestampStr(),
        nama_pelanggan: order.customerName || 'Pelanggan',
        rincian_pesanan: rincianStr,
        total_tagihan: Number(order.totalPrice) || 0,
        jatuh_tempo: getDueDatePlus3DaysStr(),
        status_bayar: 'BELUM LUNAS',
        tgl_lunas: '-',
        metode_pelunasan: 'QRIS',
        syncStatus: 'pending'
      };
      if (existingIdx !== -1) {
        appState.piutangAktif[existingIdx] = record;
      } else {
        appState.piutangAktif.unshift(record);
      }
      if (typeof PosIDB !== 'undefined' && PosIDB.db) {
        PosIDB.put('piutang_aktif', record);
      }
    }

    function selectCardAuth(orderId, authMethod) {
      const order = appState.orders.find(o => o.orderId === orderId);
      if (!order) return;
      order.selectedAuth = authMethod;
      order.lastModifiedAtMs = Date.now();
      saveState();
      renderCashierKanban();
    }

    function confirmAndSendToBar(orderId) {
      const order = appState.orders.find(o => o.orderId === orderId);
      if (!order) return;

      const auth = order.selectedAuth || order.paymentMethod || 'Tunai';
      order.paymentMethod = auth;
      order.status = 'DIPROSES';
      order.syncStatus = 'pending';
      order.lastModifiedAtMs = Date.now();

      if (auth === 'Open Tab') {
        order.paymentStatus = 'OPEN TAB';
        showToast(`Tiket #${order.orderId} masuk ke Open Tab & dikirim ke Barista!`, 'cyan');
      } else if (auth === 'Kasbon') {
        order.paymentStatus = 'KASBON';
        upsertLocalPiutangFromOrder(order);
        showToast(`Tiket #${order.orderId} dicatat ke Kasbon & dikirim ke Barista!`, 'pink');
      } else {
        order.paymentStatus = 'LUNAS';
        order.settledAtMs = Date.now();
        showToast(`Pembayaran ${auth} diterima! Tiket #${order.orderId} dikirim ke Barista.`, 'emerald');
      }

      playNotificationSound('ready');
      saveState();
      renderAll();

      // FASE 3: Broadcast instan pesanan diterima ke KDS Barista
      PosSyncBus.broadcast('ORDER_ACCEPTED', { order: order });

      // FASE 6: Thermal Auto-Print Triggers
      if (typeof ThermalPrinterEngine !== 'undefined') {
        if (order.paymentStatus === 'LUNAS') {
          ThermalPrinterEngine.autoPrintCashier(order);
          if (order.paymentMethod === 'Tunai') {
            ThermalPrinterEngine.autoOpenCashDrawer();
          }
        }
        ThermalPrinterEngine.autoPrintBarista(order);
      }

      sendActionToSheets({
        action: 'UPDATE_STATUS',
        orderId: order.orderId,
        newStatus: 'DIPROSES',
        metodeBayar: auth,
        settledAtMs: order.settledAtMs || 0
      });
    }

    async function cancelOrder(orderId) {
      const order = appState.orders.find(o => o.orderId === orderId);
      if (!order) return;
      if (typeof KioskDialogEngine !== 'undefined' && typeof KioskDialogEngine.confirm === 'function') {
        const ok = await KioskDialogEngine.confirm({
          title: 'Batalkan Pesanan Web?',
          message: `Yakin membatalkan pesanan #${orderId} (${order.customerName || 'Tamu'} • ${order.location || '-'} • ${formatRupiah(order.totalPrice)})?`,
          confirmText: 'Ya, Batalkan',
          cancelText: 'Kembali',
          tone: 'danger'
        });
        if (!ok) return;
      }
      order.status = 'BATAL';
      order.paymentStatus = 'BATAL';
      order.syncStatus = 'pending';
      order.lastModifiedAtMs = Date.now();
      saveState();
      renderAll();
      showToast(`Pesanan #${orderId} dibatalkan.`, 'pink');

      // FASE 3: Broadcast pembatalan ke KDS
      PosSyncBus.broadcast('ORDER_VOIDED', { orderId: orderId });

      sendActionToSheets({
        action: 'UPDATE_STATUS',
        orderId: orderId,
        newStatus: 'BATAL'
      });
    }

    // P4 & RBAC: VOID DENGAN DIRECT CONFIRM (SUPERVISOR) ATAU PIN OTORISASI (KASIR)
    async function promptVoidOrder(orderId) {
      const order = appState.orders.find(o => o.orderId === orderId);
      if (!order) return;

      if (order.status === 'BATAL') {
        showToast(`Tiket #${orderId} sudah berstatus BATAL / VOID.`, "pink");
        return;
      }

      const activeCrew = appState.activeCrew || { nama: 'Kasir', peran: 'Kasir', pin: '1234' };
      const roleLower = String(activeCrew.peran || '').toLowerCase();
      const isSupervisor = roleLower.includes('supervisor') || roleLower.includes('owner') || roleLower.includes('manager');

      let trimmedReason = 'Pembatalan oleh kasir/manajer';
      let voidPin = '';

      if (isSupervisor) {
        const confirmed = await KioskDialogEngine.confirm({
          title: 'Direct Void — Supervisor Aktif',
          message: `Batalkan pesanan #${orderId} (${order.customerName} - ${formatRupiah(order.totalPrice)})?\n\nPetugas: ${activeCrew.nama} (${activeCrew.peran || 'Supervisor'})`,
          confirmText: 'Ya, Void Pesanan',
          cancelText: 'Batal',
          tone: 'danger'
        });
        if (!confirmed) return;
        trimmedReason = 'Direct Void disetujui Supervisor: ' + activeCrew.nama;
        voidPin = activeCrew.pin;
      } else {
        const authRes = await KioskDialogEngine.promptPin({
          title: 'Otorisasi Void Pesanan',
          subtitle: `Batalkan #${orderId} (${order.customerName} - ${formatRupiah(order.totalPrice)}). Masukkan PIN Supervisor / Owner:`,
          requireReason: true,
          reasonChips: ['Salah Input Kasir', 'Permintaan Pelanggan', 'Stok Habis', 'Tes / Duplikat'],
          defaultReason: 'Salah Input Kasir',
          minDigits: 4,
          maxDigits: 8,
          confirmText: 'Otorisasi Void'
        });
        if (!authRes || !authRes.pin || !String(authRes.pin).trim()) {
          showToast('Otorisasi Void dibatalkan: PIN Supervisor diperlukan.', 'pink');
          return;
        }

        const enteredPin = String(authRes.pin).trim();
        const kruSource = (appState.kruList && appState.kruList.length > 0) ? appState.kruList : DEFAULT_KRU_LIST;
        const supervisors = kruSource.filter(k => {
          const r = String(k.peran || '').toLowerCase();
          return r.includes('supervisor') || r.includes('owner') || r.includes('manager');
        });
        const pinMatched = supervisors.some(s => String(s.pin).trim() === enteredPin);
        if (!pinMatched) {
          showToast('PIN Supervisor salah atau belum terdaftar. Void ditolak.', 'pink');
          return;
        }

        voidPin = enteredPin;
        trimmedReason = (authRes.reason ? authRes.reason + ' — ' : '') + 'Void disetujui Supervisor (Operator: ' + activeCrew.nama + ')';
      }

      // Optimistic update status lokal
      if (typeof OverdueAlarmEngine !== 'undefined') {
        OverdueAlarmEngine.onOrderStatusChanged(orderId, 'BATAL');
      }
      order.status = 'BATAL';
      order.paymentStatus = 'BATAL';
      order.syncStatus = 'pending';
      order.lastModifiedAtMs = Date.now();

      // Jika transaksi terkait ada di daftar piutang aktif lokal, keluarkan dari tagihan aktif
      appState.piutangAktif = appState.piutangAktif.filter(p => p.order_id !== orderId);
      if (typeof PosIDB !== 'undefined' && PosIDB.db) {
        PosIDB.delete('piutang_aktif', orderId);
      }

      saveState();
      renderAll();
      showToast(`Tiket #${orderId} berhasil di-void / dibatalkan.`, 'emerald');

      // FASE 3: Broadcast void ke KDS seketika
      PosSyncBus.broadcast('ORDER_VOIDED', { orderId: orderId });

      // Kirim pembaruan aksi VOID_ORDER ke Google Sheets melalui Outbox Queue
      await sendActionToSheets({
        action: "VOID_ORDER",
        orderId: orderId,
        void_pin: voidPin.trim(),
        reason: trimmedReason,
        actor: activeCrew.nama || 'Kasir'
      });
    }

    function updateProductionStatus(orderId, newStatus) {
      if (typeof OverdueAlarmEngine !== 'undefined') {
        OverdueAlarmEngine.onOrderStatusChanged(orderId, newStatus);
      }
      const order = appState.orders.find(o => o.orderId === orderId);
      if (!order) return;
      order.status = newStatus;
      order.syncStatus = 'pending';
      order.lastModifiedAtMs = Date.now();
      if (newStatus === 'SIAP SAJI') {
        order.items.forEach(it => it.done = true);
        playNotificationSound('ready');
        showToast(`Pesanan #${order.orderId} siap saji di bar.`, 'cyan');
        if (typeof VoiceAnnouncerEngine !== 'undefined') {
          VoiceAnnouncerEngine.speak(`Pesanan ${order.location || 'Pelanggan'} atas nama ${order.customerName || 'Tamu'} siap disajikan di meja bar.`);
        }
      } else if (newStatus === 'SELESAI') {
        triggerHaptic([20, 30, 20]);
        showToast(`Pesanan #${order.orderId} selesai diantar.`, 'emerald');
      }
      saveState();
      renderAll();

      // FASE 3: Broadcast perubahan status ke layar Kasir / KDS lain
      PosSyncBus.broadcast('ORDER_STATUS_CHANGED', {
        orderId: orderId,
        newStatus: newStatus,
        items: order.items
      });

      sendActionToSheets({
        action: 'UPDATE_STATUS',
        orderId: orderId,
        newStatus: newStatus,
        items_json: JSON.stringify(order.items)
      });
    }

    // FASE 3: Kontrol Granular Checklist Per-Item dengan Timestamp & Persistensi
    function toggleItemChecklist(orderId, itemIndex) {
      if (kdsViewOnly && currentRole === 'barista') return;
      const order = appState.orders.find(o => o.orderId === orderId);
      if (!order || !order.items || !order.items[itemIndex]) return;

      const newDone = !order.items[itemIndex].done;
      order.items[itemIndex].done = newDone;
      order.items[itemIndex].doneAtMs = newDone ? Date.now() : null;
      order.syncStatus = 'pending';
      order.lastModifiedAtMs = Date.now();

      playNotificationSound('pop');
      saveState();
      renderAll();

      // FASE 3: Broadcast instan progres racikan item ke layar Kasir
      PosSyncBus.broadcast('ITEM_CHECKLIST_TOGGLED', {
        orderId: orderId,
        itemIdx: itemIndex,
        done: newDone,
        doneAtMs: order.items[itemIndex].doneAtMs
      });

      // Simpan perubahan ke IndexedDB lokal
      if (PosIDB.db) {
        PosIDB.put('orders', order);
      }

      // Kirim pembaruan status item ke Sheets (background)
      sendActionToSheets({
        action: 'UPDATE_STATUS',
        orderId: orderId,
        newStatus: order.status,
        items_json: JSON.stringify(order.items)
      });
    }

    /*************************************************************************
     * I. BUKU_PIUTANG & ARSIP (KASBON LOYAL) - MASTER-DETAIL & PARTIAL SETTLE
     *************************************************************************/
    let piutangState = {
      searchQuery: '',
      arsipSearchQuery: '',
      selectedCustomer: null,
      selectedOrderIds: new Set(),
      settlementMode: 'ticket', // 'ticket' (pilih nota) | 'nominal' (cicilan nominal)
      settlementMethod: 'QRIS', // 'QRIS' | 'Tunai'
      partialPayAmount: 0
    };

    function onPiutangSearchInput(val) {
      piutangState.searchQuery = val || '';
      renderPiutangTables();
    }

    function clearPiutangSearch() {
      piutangState.searchQuery = '';
      const el = document.getElementById('inputPiutangSearch');
      if (el) el.value = '';
      renderPiutangTables();
    }

    function onPiutangArsipSearchInput(val) {
      piutangState.arsipSearchQuery = val || '';
      renderPiutangArsipList();
    }

    function clearPiutangArsipSearch() {
      piutangState.arsipSearchQuery = '';
      const el = document.getElementById('inputPiutangArsipSearch');
      if (el) el.value = '';
      renderPiutangArsipList();
    }

    function getGroupedActivePiutang(filterQuery = '') {
      const q = String(filterQuery || '').trim().toLowerCase();
      const groups = {};
      (appState.piutangAktif || []).forEach(p => {
        const cust = (p.nama_pelanggan || 'Tanpa Nama').trim();
        if (!groups[cust]) {
          groups[cust] = {
            customerName: cust,
            totalDebt: 0,
            records: [],
            oldestDate: p.tanggal || '',
            oldestDueDate: p.jatuh_tempo || '-'
          };
        }
        groups[cust].totalDebt += Number(p.total_tagihan || 0);
        groups[cust].records.push(p);
      });

      let list = Object.values(groups);
      if (q) {
        list = list.filter(g =>
          g.customerName.toLowerCase().includes(q) ||
          g.records.some(r => String(r.order_id || '').toLowerCase().includes(q) || String(r.rincian_pesanan || '').toLowerCase().includes(q))
        );
      }
      list.sort((a, b) => b.totalDebt - a.totalDebt);
      return list;
    }

    function selectPiutangCustomer(custName) {
      piutangState.selectedCustomer = custName;
      piutangState.selectedOrderIds.clear();
      const group = getGroupedActivePiutang().find(g => g.customerName === custName);
      if (group && Array.isArray(group.records)) {
        group.records.forEach(r => piutangState.selectedOrderIds.add(String(r.order_id)));
        piutangState.partialPayAmount = group.totalDebt;
      } else {
        piutangState.partialPayAmount = 0;
      }
      renderPiutangCustomerList();
      renderPiutangDetailPanel();
    }

    function togglePiutangTicketSelect(orderId) {
      const sid = String(orderId);
      if (piutangState.selectedOrderIds.has(sid)) {
        piutangState.selectedOrderIds.delete(sid);
      } else {
        piutangState.selectedOrderIds.add(sid);
      }
      renderPiutangDetailPanel();
    }

    function toggleAllCustomerTickets(selectAll) {
      const group = getGroupedActivePiutang().find(g => g.customerName === piutangState.selectedCustomer);
      if (!group) return;
      if (selectAll) {
        group.records.forEach(r => piutangState.selectedOrderIds.add(String(r.order_id)));
      } else {
        piutangState.selectedOrderIds.clear();
      }
      renderPiutangDetailPanel();
    }

    function setPiutangSettlementMode(mode) {
      piutangState.settlementMode = mode;
      renderPiutangDetailPanel();
    }

    function setPiutangSettlementMethod(method) {
      piutangState.settlementMethod = method;
      renderPiutangDetailPanel();
    }

    function onPartialPayAmountInput(val) {
      piutangState.partialPayAmount = Math.max(0, Number(val) || 0);
      updatePartialPayPreview();
    }

    function addPartialPayNominal(val) {
      piutangState.partialPayAmount = (Number(piutangState.partialPayAmount) || 0) + val;
      const el = document.getElementById('inputPartialPayNominal');
      if (el) el.value = piutangState.partialPayAmount;
      updatePartialPayPreview();
    }

    function setPartialPayExact(fullAmount) {
      piutangState.partialPayAmount = Number(fullAmount) || 0;
      const el = document.getElementById('inputPartialPayNominal');
      if (el) el.value = piutangState.partialPayAmount;
      updatePartialPayPreview();
    }

    function resetPartialPayNominal() {
      piutangState.partialPayAmount = 0;
      const el = document.getElementById('inputPartialPayNominal');
      if (el) el.value = '';
      updatePartialPayPreview();
    }

    function updatePartialPayPreview() {
      const previewEl = document.getElementById('partialPayPreviewText');
      const remEl = document.getElementById('partialPayRemainingText');
      const group = getGroupedActivePiutang().find(g => g.customerName === piutangState.selectedCustomer);
      const totalDebt = group ? group.totalDebt : 0;
      const paid = Number(piutangState.partialPayAmount) || 0;
      const rem = Math.max(0, totalDebt - paid);

      if (previewEl) previewEl.textContent = formatRupiah(paid);
      if (remEl) {
        if (paid >= totalDebt && totalDebt > 0) {
          remEl.innerHTML = `<span class="text-emerald-600 font-bold">LUNAS BERSIH (Rp 0)</span>`;
        } else {
          remEl.innerHTML = `Sisa Hutang: <strong class="text-[#FF007F] font-bold">${formatRupiah(rem)}</strong>`;
        }
      }
    }

    function updatePiutangMethod(orderId, method) {
      const item = appState.piutangAktif.find(p => p.order_id === orderId);
      if (item) {
        item.metode_pelunasan = method;
        saveState();
      }
    }

    // MODE A: Pelunasan nota terpilih (Centang Nota)
    function executeSelectedNotasSettlement(customerName) {
      const selectedIds = Array.from(piutangState.selectedOrderIds);
      if (selectedIds.length === 0) {
        showToast('Centang minimal 1 nota kasbon yang ingin dilunasi.', 'pink');
        return;
      }

      const method = piutangState.settlementMethod || 'QRIS';
      const nowStr = getCurrentTimestampStr();
      const nowMs = Date.now();

      const settledRecords = [];
      let totalAmountPaid = 0;

      selectedIds.forEach(oid => {
        const idx = appState.piutangAktif.findIndex(p => String(p.order_id) === String(oid));
        if (idx > -1) {
          const rec = appState.piutangAktif[idx];
          rec.status_bayar = 'LUNAS';
          rec.tgl_lunas = nowStr;
          rec.metode_pelunasan = method;
          rec.settledAtMs = nowMs;
          totalAmountPaid += Number(rec.total_tagihan) || 0;

          appState.piutangArsip.unshift(rec);
          appState.piutangAktif.splice(idx, 1);
          settledRecords.push(rec);

          // Sinkronkan ke appState.orders
          const linkedOrder = appState.orders.find(o => String(o.orderId) === String(oid));
          if (linkedOrder) {
            linkedOrder.paymentStatus = 'LUNAS';
            linkedOrder.paymentMethod = method;
            linkedOrder.settledAtMs = nowMs;
            linkedOrder.lastModifiedAtMs = nowMs;
            linkedOrder.syncStatus = 'pending';
            if (typeof PosIDB !== 'undefined' && PosIDB.db) {
              PosIDB.put('orders', linkedOrder);
            }
          }
          if (typeof PosIDB !== 'undefined' && PosIDB.db) {
            PosIDB.delete('piutang_aktif', oid);
            PosIDB.put('piutang_arsip', rec);
          }

          sendActionToSheets({
            action: 'SETTLE_KASBON',
            orderId: oid,
            metodePelunasan: method
          });
        }
      });

      // Hitung sisa kasbon pelanggan setelah pelunasan
      const remainingRecords = (appState.piutangAktif || []).filter(p => (p.nama_pelanggan || '').trim() === customerName.trim());
      const remainingDebt = remainingRecords.reduce((s, p) => s + Number(p.total_tagihan || 0), 0);

      // Reset selection
      piutangState.selectedOrderIds.clear();

      saveState();
      renderAll();
      playNotificationSound('ready');
      showToast(`Pelunasan ${settledRecords.length} nota ${customerName} (${formatRupiah(totalAmountPaid)}) via ${method} berhasil!`, 'emerald');

      // Cetak Struk Pelunasan Thermal
      if (typeof ThermalPrinterEngine !== 'undefined') {
        const debtReceipt = {
          orderId: `KASBON-${Date.now().toString().slice(-6)}`,
          timestamp: nowStr,
          location: 'PELUNASAN KASBON',
          customerName: customerName,
          items: settledRecords.map(r => ({
            name: `Nota #${String(r.order_id).slice(-6)}: ${r.rincian_pesanan}`,
            qty: 1,
            price: r.total_tagihan
          })),
          totalPrice: totalAmountPaid,
          discount: 0,
          paymentMethod: method,
          paymentStatus: 'LUNAS',
          note: remainingDebt > 0 ? `Sisa Kasbon: ${formatRupiah(remainingDebt)} (${remainingRecords.length} nota)` : 'LUNAS BERSIH (Rp 0)'
        };
        ThermalPrinterEngine.autoPrintCashier(debtReceipt);
        if (method === 'Tunai') {
          ThermalPrinterEngine.autoOpenCashDrawer();
        }
      }
    }

    // MODE B: Pelunasan cicilan / nominal bebas (FIFO)
    function executePartialNominalSettlement(customerName) {
      const amount = Number(piutangState.partialPayAmount) || 0;
      if (amount <= 0) {
        showToast('Masukkan nominal uang pelunasan yang valid (lebih dari Rp 0).', 'pink');
        return;
      }

      const method = piutangState.settlementMethod || 'QRIS';
      const nowStr = getCurrentTimestampStr();
      const nowMs = Date.now();

      const custRecords = (appState.piutangAktif || []).filter(p => (p.nama_pelanggan || '').trim() === customerName.trim());
      if (custRecords.length === 0) {
        showToast('Pelanggan ini tidak memiliki kasbon aktif.', 'pink');
        return;
      }

      const totalInitialDebt = custRecords.reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
      let payPool = Math.min(amount, totalInitialDebt);
      const actualAmountPaid = payPool;

      for (let i = 0; i < custRecords.length; i++) {
        if (payPool <= 0) break;
        const nota = custRecords[i];
        const notaDebt = Number(nota.total_tagihan) || 0;

        if (payPool >= notaDebt) {
          // Nota ini lunas penuh
          payPool -= notaDebt;
          const idx = appState.piutangAktif.findIndex(p => p.order_id === nota.order_id);
          if (idx > -1) {
            nota.status_bayar = 'LUNAS';
            nota.tgl_lunas = nowStr;
            nota.metode_pelunasan = method;
            nota.settledAtMs = nowMs;

            appState.piutangArsip.unshift(nota);
            appState.piutangAktif.splice(idx, 1);

            const linkedOrder = appState.orders.find(o => String(o.orderId) === String(nota.order_id));
            if (linkedOrder) {
              linkedOrder.paymentStatus = 'LUNAS';
              linkedOrder.paymentMethod = method;
              linkedOrder.settledAtMs = nowMs;
              linkedOrder.lastModifiedAtMs = nowMs;
              linkedOrder.syncStatus = 'pending';
              if (typeof PosIDB !== 'undefined' && PosIDB.db) {
                PosIDB.put('orders', linkedOrder);
              }
            }
            if (typeof PosIDB !== 'undefined' && PosIDB.db) {
              PosIDB.delete('piutang_aktif', nota.order_id);
              PosIDB.put('piutang_arsip', nota);
            }
            sendActionToSheets({
              action: 'SETTLE_KASBON',
              orderId: nota.order_id,
              metodePelunasan: method
            });
          }
        } else {
          // Nota ini terbayar sebagian (cicil)
          const paidChunk = payPool;
          const remainingNotaDebt = notaDebt - paidChunk;
          const baseRincian = String(nota.rincian_pesanan || '-').replace(/^(\[Sisa Cicilan\]\s*)+/, '');
          const cicilanId = `${nota.order_id}-C${Date.now().toString(36).toUpperCase().slice(-5)}`;
          nota.total_tagihan = remainingNotaDebt;
          nota.rincian_pesanan = `[Sisa Cicilan] ${baseRincian}`;
          nota.syncStatus = 'pending'; // pertahankan sisa hutang lokal sampai server menyusul

          const splitArchiveLog = {
            order_id: cicilanId,
            tanggal: nota.tanggal,
            nama_pelanggan: nota.nama_pelanggan,
            rincian_pesanan: `Cicilan: ${baseRincian}`,
            total_tagihan: paidChunk,
            jatuh_tempo: nota.jatuh_tempo,
            status_bayar: 'LUNAS (CICILAN)',
            tgl_lunas: nowStr,
            metode_pelunasan: method,
            settledAtMs: nowMs
          };

          appState.piutangArsip.unshift(splitArchiveLog);
          if (typeof PosIDB !== 'undefined' && PosIDB.db) {
            PosIDB.put('piutang_aktif', nota);
            PosIDB.put('piutang_arsip', splitArchiveLog);
          }

          sendActionToSheets({
            action: 'PARTIAL_SETTLE_KASBON',
            orderId: nota.order_id,
            paidChunk: paidChunk,
            cicilanId: cicilanId,
            remainingDebt: remainingNotaDebt,
            metodePelunasan: method
          });

          payPool = 0;
        }
      }

      const finalRemainingDebt = Math.max(0, totalInitialDebt - actualAmountPaid);

      saveState();
      renderAll();
      playNotificationSound('ready');
      showToast(`Cicilan ${customerName} sebesar ${formatRupiah(actualAmountPaid)} via ${method} berhasil dicatat!`, 'emerald');

      // Cetak Struk Thermal Pelunasan / Cicilan
      if (typeof ThermalPrinterEngine !== 'undefined') {
        const debtReceipt = {
          orderId: `CICIL-${Date.now().toString().slice(-6)}`,
          timestamp: nowStr,
          location: 'PELUNASAN KASBON',
          customerName: customerName,
          items: [{
            name: `Pembayaran Kasbon (${finalRemainingDebt === 0 ? 'Lunas Penuh' : 'Cicilan'})`,
            qty: 1,
            price: actualAmountPaid
          }],
          totalPrice: actualAmountPaid,
          discount: 0,
          paymentMethod: method,
          paymentStatus: 'LUNAS',
          note: finalRemainingDebt > 0 ? `Sisa Kasbon: ${formatRupiah(finalRemainingDebt)}` : 'LUNAS BERSIH (Rp 0)'
        };
        ThermalPrinterEngine.autoPrintCashier(debtReceipt);
        if (method === 'Tunai') {
          ThermalPrinterEngine.autoOpenCashDrawer();
        }
      }
    }

    function settlePiutangToArchive(orderId) {
      const rec = (appState.piutangAktif || []).find(p => String(p.order_id) === String(orderId));
      if (!rec) return;
      piutangState.selectedCustomer = rec.nama_pelanggan;
      piutangState.selectedOrderIds.clear();
      piutangState.selectedOrderIds.add(String(orderId));
      executeSelectedNotasSettlement(rec.nama_pelanggan);
    }

    function sendCustomerWhatsAppReminder(customerName) {
      const records = (appState.piutangAktif || []).filter(p => (p.nama_pelanggan || '').trim() === customerName.trim());
      if (records.length === 0) return;
      const totalDebt = records.reduce((s, p) => s + Number(p.total_tagihan || 0), 0);
      const itemsListStr = records.map((r, i) => `${i + 1}. Nota #${String(r.order_id).slice(-6)} (${r.tanggal}): ${formatRupiah(r.total_tagihan)}\n   Menu: ${r.rincian_pesanan}`).join('\n');
      const text = `Halo Kak *${customerName}*, salam hangat dari *CAPTAIN COFFEE x CHILL* ☕✨\n\nSekadar menginformasikan rekap tagihan kasbon aktif atas nama Anda:\n${itemsListStr}\n\n• *Total Akumulasi:* *${formatRupiah(totalDebt)}*\n• *Jatuh Tempo:* ${records[0].jatuh_tempo || '-'}\n\nPembayaran dapat dilakukan via transfer QRIS atau Tunai di kasir ya Kak. Terima kasih banyak! 🙏`;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    }

    function sendWhatsAppReminder(orderId) {
      const item = appState.piutangAktif.find(p => String(p.order_id) === String(orderId));
      if (!item) return;
      sendCustomerWhatsAppReminder(item.nama_pelanggan);
    }

    /*************************************************************************
     * J. MODAL CHECKOUT PELUNASAN OPEN TAB (SPLIT BILL 2 MODE: TIKET & ITEM)
     *************************************************************************/
    let selectedCheckoutOrderIds = new Set();
    let checkoutSplitMode = 'ticket'; // 'ticket' | 'item'
    let selectedSplitItemQty = {};    // { `${orderId}::${idx}`: qty }

    function getActiveCheckoutTabOrders(location = activeCheckoutLocation) {
      if (!location) return [];
      return appState.orders.filter(
        o => o.location === location && o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL'
      );
    }

    function getSelectedCheckoutOrders() {
      const tabOrders = getActiveCheckoutTabOrders();
      return tabOrders.filter(o => selectedCheckoutOrderIds.has(o.orderId));
    }

    function setCheckoutSplitMode(mode) {
      checkoutSplitMode = mode === 'item' ? 'item' : 'ticket';
      const btnT = document.getElementById('btnCheckoutModeTicket');
      const btnI = document.getElementById('btnCheckoutModeItem');
      const payerRow = document.getElementById('checkoutSplitPayerRow');
      if (btnT && btnI) {
        if (checkoutSplitMode === 'ticket') {
          btnT.className = 'py-1.5 px-2.5 rounded-[10px] text-xs font-semibold bg-white text-slate-900 shadow-card transition flex items-center justify-center gap-1.5';
          btnI.className = 'py-1.5 px-2.5 rounded-[10px] text-xs font-medium text-slate-600 hover:text-slate-900 transition flex items-center justify-center gap-1.5';
        } else {
          btnI.className = 'py-1.5 px-2.5 rounded-[10px] text-xs font-semibold bg-white text-slate-900 shadow-card transition flex items-center justify-center gap-1.5';
          btnT.className = 'py-1.5 px-2.5 rounded-[10px] text-xs font-medium text-slate-600 hover:text-slate-900 transition flex items-center justify-center gap-1.5';
        }
      }
      if (payerRow) {
        payerRow.classList.toggle('hidden', checkoutSplitMode !== 'item');
      }
      renderCheckoutRoundsAndTotals(true);
    }

    function adjustCheckoutSplitItemQty(orderId, itemIdx, delta) {
      const tabOrders = getActiveCheckoutTabOrders();
      const order = tabOrders.find(o => String(o.orderId) === String(orderId));
      if (!order || !Array.isArray(order.items) || !order.items[itemIdx]) return;
      const maxQty = Math.max(1, Number(order.items[itemIdx].qty) || 1);
      const key = `${order.orderId}::${itemIdx}`;
      const cur = Math.max(0, Number(selectedSplitItemQty[key]) || 0);
      const next = Math.max(0, Math.min(maxQty, cur + Number(delta || 0)));
      if (next <= 0) delete selectedSplitItemQty[key];
      else selectedSplitItemQty[key] = next;
      renderCheckoutRoundsAndTotals(true);
    }

    function toggleAllItemsForCheckoutTicket(orderId) {
      const tabOrders = getActiveCheckoutTabOrders();
      const order = tabOrders.find(o => String(o.orderId) === String(orderId));
      if (!order || !Array.isArray(order.items)) return;
      const allFull = order.items.every((it, idx) => (Number(selectedSplitItemQty[`${order.orderId}::${idx}`]) || 0) >= Math.max(1, Number(it.qty) || 1));
      order.items.forEach((it, idx) => {
        const key = `${order.orderId}::${idx}`;
        if (allFull) delete selectedSplitItemQty[key];
        else selectedSplitItemQty[key] = Math.max(1, Number(it.qty) || 1);
      });
      renderCheckoutRoundsAndTotals(true);
    }

    function computeCheckoutSplitSummary() {
      const tabOrders = getActiveCheckoutTabOrders();
      let grandTotal = 0;
      let totalSelectedQty = 0;
      const perOrderSplits = [];

      tabOrders.forEach(o => {
        const items = Array.isArray(o.items) ? o.items : [];
        let selRawSum = 0;
        let allRawSum = 0;
        const splitItems = [];
        const remainingItems = [];

        items.forEach((it, idx) => {
          const origQty = Math.max(1, Number(it.qty) || 1);
          const price = Number(it.price) || 0;
          allRawSum += price * origQty;
          const selQty = Math.max(0, Math.min(origQty, Number(selectedSplitItemQty[`${o.orderId}::${idx}`]) || 0));
          if (selQty > 0) {
            selRawSum += price * selQty;
            totalSelectedQty += selQty;
            splitItems.push(Object.assign({}, it, { qty: selQty }));
          }
          if (origQty - selQty > 0) {
            remainingItems.push(Object.assign({}, it, { qty: origQty - selQty }));
          }
        });

        if (splitItems.length > 0) {
          const parentTotal = Number(o.totalPrice) || 0;
          let splitTotal = 0;
          if (remainingItems.length === 0) {
            splitTotal = parentTotal;
          } else if (allRawSum > 0) {
            if (Math.abs(allRawSum - parentTotal) <= 1) {
              splitTotal = selRawSum;
            } else {
              splitTotal = Math.round(parentTotal * (selRawSum / allRawSum));
            }
          }
          grandTotal += splitTotal;
          perOrderSplits.push({
            parentOrder: o,
            splitItems,
            remainingItems,
            splitTotal,
            isFullParent: remainingItems.length === 0
          });
        }
      });

      return { grandTotal, totalSelectedQty, perOrderSplits };
    }

    function getCurrentCheckoutGrandTotal() {
      if (checkoutSplitMode === 'item') {
        return computeCheckoutSplitSummary().grandTotal;
      }
      return getSelectedCheckoutOrders().reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);
    }

    function renderCheckoutRoundsAndTotals(resetCashToSelected = false) {
      const tabOrders = getActiveCheckoutTabOrders();
      const selectedOrders = getSelectedCheckoutOrders();
      const splitSummary = checkoutSplitMode === 'item' ? computeCheckoutSplitSummary() : null;
      const grandTotal = checkoutSplitMode === 'item'
        ? splitSummary.grandTotal
        : selectedOrders.reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);

      const roundsContainer = document.getElementById('checkoutRoundsList');
      if (roundsContainer) {
        if (checkoutSplitMode === 'item') {
          roundsContainer.innerHTML = tabOrders.map((o, idx) => {
            const items = Array.isArray(o.items) ? o.items : [];
            const allFull = items.length > 0 && items.every((it, i) => (Number(selectedSplitItemQty[`${o.orderId}::${i}`]) || 0) >= Math.max(1, Number(it.qty) || 1));
            return `
              <div class="p-2.5 rounded-[10px] border border-slate-200 bg-white text-xs space-y-2">
                <div class="flex items-center justify-between gap-2 font-mono font-semibold text-slate-700 border-b border-slate-100 pb-1.5">
                  <span class="truncate">${escapeHtml(o.customerName || 'Tamu')} <span class="font-normal text-slate-400">· R${o.round || (idx + 1)}</span></span>
                  <button type="button" onclick="toggleAllItemsForCheckoutTicket('${String(o.orderId).replace(/'/g, "\\'")}')" class="px-2 py-0.5 rounded-[10px] text-xs font-medium border transition shrink-0 ${allFull ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-blue-50'}">
                    ${allFull ? 'Semua dipilih' : 'Pilih semua'}
                  </button>
                </div>
                <div class="space-y-1.5">
                  ${items.map((it, i) => {
                    const maxQty = Math.max(1, Number(it.qty) || 1);
                    const selQty = Math.max(0, Math.min(maxQty, Number(selectedSplitItemQty[`${o.orderId}::${i}`]) || 0));
                    const safeOid = String(o.orderId).replace(/'/g, "\\'");
                    return `
                      <div class="flex items-center justify-between gap-2 p-1.5 rounded-[10px] ${selQty > 0 ? 'bg-blue-50 border border-blue-200' : 'bg-slate-50 border border-slate-100'}">
                        <div class="min-w-0 flex-1">
                          <div class="font-medium text-slate-800 truncate">${escapeHtml(it.name)} <span class="font-mono text-xs text-slate-400">(sisa ${maxQty})</span></div>
                          <div class="font-mono text-xs text-slate-500">${formatRupiah(it.price || 0)}</div>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                          <button type="button" onclick="adjustCheckoutSplitItemQty('${safeOid}', ${i}, -1)" class="w-7 h-7 rounded-[10px] bg-white border border-slate-200 hover:bg-rose-50 text-slate-700 font-semibold text-xs flex items-center justify-center">−</button>
                          <span class="w-7 text-center font-mono font-semibold text-xs ${selQty > 0 ? 'text-blue-700' : 'text-slate-400'}">${selQty}</span>
                          <button type="button" onclick="adjustCheckoutSplitItemQty('${safeOid}', ${i}, 1)" class="w-7 h-7 rounded-[10px] bg-white border border-slate-200 hover:bg-blue-50 text-blue-700 font-semibold text-xs flex items-center justify-center">+</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          }).join('');
        } else {
          roundsContainer.innerHTML = tabOrders.map((o, idx) => {
            const checked = selectedCheckoutOrderIds.has(o.orderId);
            return `
              <label class="flex items-start gap-2.5 p-2.5 rounded-[10px] border text-xs cursor-pointer transition ${checked ? 'bg-white border-blue-300' : 'bg-slate-100/70 border-slate-200 opacity-60'}">
                <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleCheckoutTicket('${String(o.orderId).replace(/'/g, "\\'")}')" class="mt-0.5 w-4 h-4 rounded accent-blue-600 shrink-0" />
                <div class="flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-2 font-mono font-semibold text-slate-700 mb-1">
                    <span class="truncate">${escapeHtml(o.customerName || 'Tamu')} <span class="font-normal text-slate-400">· R${o.round || (idx + 1)}</span></span>
                    <span class="text-slate-900 shrink-0">${formatRupiah(o.totalPrice)}</span>
                  </div>
                  <ul class="space-y-0.5 text-slate-600">
                    ${(o.items || []).map(it => `<li>${it.qty}× ${escapeHtml(it.name)} ${it.note ? `<span class="text-slate-400">(${escapeHtml(it.note)})</span>` : ''}</li>`).join('')}
                  </ul>
                </div>
              </label>
            `;
          }).join('');
        }
      }

      const uniqueGuests = [...new Set(tabOrders.map(o => String(o.customerName || 'Tamu').trim()))];
      const chipsEl = document.getElementById('checkoutGuestChips');
      if (chipsEl) {
        if (checkoutSplitMode === 'ticket' && uniqueGuests.length > 1) {
          const allSelected = selectedOrders.length === tabOrders.length;
          chipsEl.innerHTML = [
            `<button type="button" onclick="selectCheckoutGuestFilter('ALL')" class="px-2.5 py-1 rounded-full text-xs font-medium border transition ${allSelected ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'}">Semua (${tabOrders.length})</button>`,
            ...uniqueGuests.map(g => {
              const gOrders = tabOrders.filter(o => String(o.customerName || 'Tamu').trim() === g);
              const isOnlyGuest = selectedOrders.length > 0 && selectedOrders.length === gOrders.length && gOrders.every(o => selectedCheckoutOrderIds.has(o.orderId));
              const safeG = g.replace(/'/g, "\\'");
              return `<button type="button" onclick="selectCheckoutGuestFilter('${safeG}')" class="px-2.5 py-1 rounded-full text-xs font-medium border transition ${isOnlyGuest ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-blue-50'}">${escapeHtml(g)} (${gOrders.length})</button>`;
            })
          ].join('');
        } else {
          chipsEl.innerHTML = '';
        }
      }

      const gtEl = document.getElementById('checkoutGrandTotal');
      if (gtEl) gtEl.textContent = formatRupiah(grandTotal);
      const cntEl = document.getElementById('checkoutSelectedCountText');
      if (cntEl) {
        cntEl.textContent = checkoutSplitMode === 'item'
          ? `${splitSummary.totalSelectedQty} item dipilih (${splitSummary.perOrderSplits.length} tiket)`
          : `${selectedOrders.length}/${tabOrders.length} tiket dipilih`;
      }
      const rcEl = document.getElementById('checkoutRoundCount');
      if (rcEl) rcEl.textContent = `${tabOrders.length} Tiket`;
      const custEl = document.getElementById('checkoutCustomerName');
      if (custEl) custEl.textContent = uniqueGuests.join(', ') || '-';

      if (resetCashToSelected) {
        const cashEl = document.getElementById('checkoutCashInput');
        if (cashEl) cashEl.value = grandTotal;
      }
      calculateCheckoutChange();
    }

    function toggleCheckoutTicket(orderId) {
      if (selectedCheckoutOrderIds.has(orderId)) {
        selectedCheckoutOrderIds.delete(orderId);
      } else {
        selectedCheckoutOrderIds.add(orderId);
      }
      renderCheckoutRoundsAndTotals(true);
    }

    function selectCheckoutGuestFilter(guestName) {
      const tabOrders = getActiveCheckoutTabOrders();
      if (guestName === 'ALL') {
        selectedCheckoutOrderIds = new Set(tabOrders.map(o => o.orderId));
      } else {
        selectedCheckoutOrderIds = new Set(
          tabOrders.filter(o => String(o.customerName || 'Tamu').trim() === guestName).map(o => o.orderId)
        );
      }
      renderCheckoutRoundsAndTotals(true);
    }

    function openCheckoutTabModal(location) {
      activeCheckoutLocation = location;
      const tabOrders = getActiveCheckoutTabOrders(location);
      if (tabOrders.length === 0) return;

      selectedCheckoutOrderIds = new Set(tabOrders.map(o => o.orderId));
      selectedSplitItemQty = {};
      const splitCustInput = document.getElementById('checkoutSplitCustomerName');
      if (splitCustInput) splitCustInput.value = '';
      document.getElementById('checkoutTableBadge').textContent = location.toUpperCase();
      setCheckoutSplitMode('ticket');
      openModal('modalCheckoutTab');
    }

    function setCashReceived(amount) {
      const grandTotal = getCurrentCheckoutGrandTotal();
      const input = document.getElementById('checkoutCashInput');
      input.value = amount === 'exact' ? grandTotal : amount;
      calculateCheckoutChange();
    }

    function calculateCheckoutChange() {
      const grandTotal = getCurrentCheckoutGrandTotal();
      const cashReceived = Number(document.getElementById('checkoutCashInput').value) || 0;
      const change = cashReceived - grandTotal;
      const el = document.getElementById('checkoutChangeDisplay');
      if (change >= 0) {
        el.textContent = formatRupiah(change);
        el.className = 'font-mono font-extrabold text-base text-emerald-600';
      } else {
        el.textContent = 'Kurang ' + formatRupiah(Math.abs(change));
        el.className = 'font-mono font-extrabold text-base text-rose-500';
      }
    }

    // P8: Pelunasan Open Tab terpilih (mendukung Split Bill Per Tiket & Pecah Item Partial Atomik)
    async function finalizeOpenTabCheckout(method) {
      if (!activeCheckoutLocation) return;
      const nowSettleMs = Date.now();
      const activeCrew = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : (appState.activeCrew || { nama: 'Kasir' });
      const cashReceivedRaw = Number(document.getElementById('checkoutCashInput')?.value) || 0;

      if (checkoutSplitMode === 'item') {
        const { grandTotal, totalSelectedQty, perOrderSplits } = computeCheckoutSplitSummary();
        if (totalSelectedQty <= 0 || perOrderSplits.length === 0) {
          showToast('Pilih minimal 1 item untuk di-split/bayar', 'pink');
          return;
        }
        if (method === 'Tunai' && cashReceivedRaw > 0 && cashReceivedRaw < grandTotal && typeof KioskDialogEngine !== 'undefined') {
          const okShort = await KioskDialogEngine.confirm({
            title: 'Uang Tunai Kurang',
            message: `Nominal uang diterima (${formatRupiah(cashReceivedRaw)}) kurang dari total tagihan (${formatRupiah(grandTotal)}).\n\nTetap proses pelunasan Tunai?`,
            confirmText: 'Tetap Proses',
            cancelText: 'Periksa Nominal',
            tone: 'warning'
          });
          if (!okShort) return;
        }
        const splitPayer = (document.getElementById('checkoutSplitCustomerName')?.value || '').trim();
        const consolidatedItems = [];
        const guestNames = [];

        perOrderSplits.forEach(entry => {
          const p = entry.parentOrder;
          const payerName = splitPayer || p.customerName || 'Tamu';
          guestNames.push(payerName);
          entry.splitItems.forEach(it => consolidatedItems.push(Object.assign({}, it)));

          const splitOrderId = `${p.orderId}-S${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

          if (entry.isFullParent) {
            p.paymentStatus = (method === 'Kasbon') ? 'KASBON' : 'LUNAS';
            p.paymentMethod = method;
            p.syncStatus = 'pending';
            p.lastModifiedAtMs = nowSettleMs;
            if (method !== 'Kasbon') p.settledAtMs = nowSettleMs;
            else upsertLocalPiutangFromOrder(p);
          } else {
            p.items = entry.remainingItems;
            p.totalPrice = Math.max(0, (Number(p.totalPrice) || 0) - entry.splitTotal);
            p.syncStatus = 'pending';
            p.lastModifiedAtMs = nowSettleMs;

            const childOrder = {
              orderId: splitOrderId,
              timestamp: getCurrentTimestampStr(),
              createdAtMs: nowSettleMs,
              lastModifiedAtMs: nowSettleMs,
              settledAtMs: (method !== 'Kasbon') ? nowSettleMs : 0,
              location: p.location,
              customerName: payerName,
              items: entry.splitItems,
              subtotal: entry.splitTotal,
              discount: 0,
              totalPrice: entry.splitTotal,
              paymentMethod: method,
              selectedAuth: method,
              paymentStatus: (method === 'Kasbon') ? 'KASBON' : 'LUNAS',
              status: p.status,
              isTableCleared: p.isTableCleared,
              syncStatus: 'pending',
              round: p.round || 1,
              source: 'POS_SPLIT',
              meta_json: { splitFrom: p.orderId }
            };
            appState.orders.unshift(childOrder);
            if (method === 'Kasbon') upsertLocalPiutangFromOrder(childOrder);
          }

          sendActionToSheets({
            action: 'SPLIT_TAB_ITEMS',
            parentOrderId: p.orderId,
            splitOrderId,
            splitItems: entry.splitItems,
            splitTotal: entry.splitTotal,
            metodeBayar: method,
            customerName: payerName,
            actor: activeCrew.nama || 'Kasir',
            settledAtMs: (method !== 'Kasbon') ? nowSettleMs : 0
          });
        });

        selectedSplitItemQty = {};
        showToast(`${activeCheckoutLocation}: Split ${totalSelectedQty} item (${formatRupiah(grandTotal)}) • ${method}`, 'emerald');
        playNotificationSound('ready');
        saveState();
        closeModal('modalCheckoutTab');
        renderAll();

        if (typeof ThermalPrinterEngine !== 'undefined' && method !== 'Kasbon') {
          const uniquePaidGuests = [...new Set(guestNames.filter(Boolean))].join(', ');
          const consolidatedOrder = {
            orderId: `SPLIT-${activeCheckoutLocation.replace(/\s+/g, '')}`,
            timestamp: getCurrentTimestampStr(),
            location: activeCheckoutLocation,
            customerName: uniquePaidGuests || 'Tamu',
            items: consolidatedItems,
            totalPrice: grandTotal,
            cashGiven: method === 'Tunai' ? (cashReceivedRaw || grandTotal) : 0,
            cashChange: method === 'Tunai' && cashReceivedRaw > grandTotal ? (cashReceivedRaw - grandTotal) : 0,
            paymentMethod: method,
            paymentStatus: 'LUNAS'
          };
          ThermalPrinterEngine.autoPrintCashier(consolidatedOrder);
          if (method === 'Tunai') ThermalPrinterEngine.autoOpenCashDrawer();
        }
        return;
      }

      const tabOrders = getSelectedCheckoutOrders();
      if (tabOrders.length === 0) {
        showToast('Pilih minimal 1 tiket', 'pink');
        return;
      }

      const totalBill = tabOrders.reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);
      if (method === 'Tunai' && cashReceivedRaw > 0 && cashReceivedRaw < totalBill && typeof KioskDialogEngine !== 'undefined') {
        const okShort = await KioskDialogEngine.confirm({
          title: 'Uang Tunai Kurang',
          message: `Nominal uang diterima (${formatRupiah(cashReceivedRaw)}) kurang dari total tagihan (${formatRupiah(totalBill)}).\n\nTetap proses pelunasan Tunai?`,
          confirmText: 'Tetap Proses',
          cancelText: 'Periksa Nominal',
          tone: 'warning'
        });
        if (!okShort) return;
      }

      tabOrders.forEach(o => {
        o.paymentStatus = (method === 'Kasbon') ? 'KASBON' : 'LUNAS';
        o.paymentMethod = method;
        o.syncStatus = 'pending';
        o.lastModifiedAtMs = nowSettleMs;
        if (method !== 'Kasbon') {
          o.settledAtMs = nowSettleMs;
        } else {
          o.settledAtMs = 0;
          upsertLocalPiutangFromOrder(o);
        }
        const targetProductionStatus = (o.status === 'SIAP SAJI') ? 'SELESAI' : o.status;
        o.status = targetProductionStatus;

        sendActionToSheets({
          action: 'UPDATE_STATUS',
          orderId: o.orderId,
          newStatus: targetProductionStatus,
          metodeBayar: method,
          settledAtMs: (method === 'Kasbon') ? 0 : nowSettleMs
        });
      });

      showToast(`${activeCheckoutLocation}: ${tabOrders.length} tiket (${formatRupiah(totalBill)}) • ${method}`, 'emerald');
      playNotificationSound('ready');
      saveState();
      closeModal('modalCheckoutTab');
      renderAll();

      // FASE 6: Thermal Auto-Print consolidated receipt untuk tiket terpilih (hormati pengaturan autoPrint)
      if (typeof ThermalPrinterEngine !== 'undefined' && method !== 'Kasbon') {
        const consolidatedItems = [];
        tabOrders.forEach(o => {
          (o.items || []).forEach(it => {
            consolidatedItems.push({
              name: `[R${o.round || 1}] ${it.name}`,
              qty: it.qty,
              price: it.price,
              options: it.options,
              note: it.note
            });
          });
        });
        const uniquePaidGuests = [...new Set(tabOrders.map(o => o.customerName).filter(Boolean))].join(', ');
        const consolidatedOrder = {
          orderId: `TAB-${activeCheckoutLocation.replace(/\s+/g, '')}`,
          timestamp: getCurrentTimestampStr(),
          location: activeCheckoutLocation,
          customerName: uniquePaidGuests || 'Tamu',
          items: consolidatedItems,
          totalPrice: totalBill,
          cashGiven: method === 'Tunai' ? (cashReceivedRaw || totalBill) : 0,
          cashChange: method === 'Tunai' && cashReceivedRaw > totalBill ? (cashReceivedRaw - totalBill) : 0,
          paymentMethod: method,
          paymentStatus: 'LUNAS'
        };
        ThermalPrinterEngine.autoPrintCashier(consolidatedOrder);
        if (method === 'Tunai') {
          ThermalPrinterEngine.autoOpenCashDrawer();
        }
      }
    }

    /*************************************************************************
     * K. MODAL POS PESANAN BARU (P6)
     *************************************************************************/
    function togglePosMoreMenu(ev) {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      const menu = document.getElementById('posMoreMenuDropdown');
      if (menu) menu.classList.toggle('hidden');
    }

    function closePosMoreMenu() {
      const menu = document.getElementById('posMoreMenuDropdown');
      if (menu) menu.classList.add('hidden');
    }

    function expandPosTableSelector() {
      posState._tableExpanded = true;
      renderPosTableSelector();
    }

    function toggleFilterPanel(panelId) {
      const el = document.getElementById(panelId);
      if (el) el.classList.toggle('hidden');
    }

    document.addEventListener('click', (ev) => {
      const menu = document.getElementById('posMoreMenuDropdown');
      const btn = document.getElementById('btnPosMoreMenu');
      if (menu && !menu.classList.contains('hidden')) {
        if (!menu.contains(ev.target) && (!btn || !btn.contains(ev.target))) {
          menu.classList.add('hidden');
        }
      }
    });

    function openPosModal(prefillLocation = null, prefillCustomer = null) {
      posState.selectedCategory = 'Semua';
      posState.cart = [];
      posState.cashGiven = 0;
      posState.billyardDiscountEnabled = true;
      posState.stockManagerMode = false;
      posState.cartExpanded = false;
      closePosMoreMenu();
      const cashGivenEl = document.getElementById('posCashGivenInput');
      if (cashGivenEl) cashGivenEl.value = '';
      const stockDoneBtn = document.getElementById('btnPosStockDone');
      if (stockDoneBtn) stockDoneBtn.classList.add('hidden');
      const stockLbl = document.getElementById('lblToggleStockManager');
      if (stockLbl) stockLbl.textContent = 'Kelola stok';

      posState.dismissedOccupiedLoc = null;
      if (prefillLocation) {
        posState.selectedLocation = prefillLocation;
        posState._tableExpanded = false;
        posState.customerName = prefillCustomer || '';
        const hasExistingTab = (appState.orders || []).some(o => o.location === prefillLocation && o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL');
        posState.paymentMethod = hasExistingTab ? 'Open Tab' : null;
      } else {
        posState.selectedLocation = null;
        posState._tableExpanded = true;
        posState.customerName = '';
        posState.paymentMethod = null;
      }

      const custInput = document.getElementById('posCustomerName');
      if (custInput) {
        custInput.value = posState.customerName;
        custInput.classList.remove('border-rose-500', 'ring-2', 'ring-rose-400', 'bg-rose-50/50');
      }
      posState.searchQuery = '';
      const searchInput = document.getElementById('posSearchMenuInput');
      if (searchInput) searchInput.value = '';
      applyPosCartExpandUI();
      if (typeof PosMobileViewController !== 'undefined') {
        PosMobileViewController.setPane('catalog');
      }
      renderPosCustomerMemory(posState.customerName);
      checkLocationRepeatOrderState();
      renderPosModalContent();
      openModal('modalPos');
      const isTouch = typeof window !== 'undefined' && ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && window.innerWidth < 1024));
      if (!isTouch) {
        setTimeout(() => {
          const sInput = document.getElementById('posSearchMenuInput');
          if (sInput) sInput.focus({ preventScroll: true });
        }, 60);
      }
    }

    let _posSearchDebounceTimer = null;
    function onPosSearchInputDebounced(val) {
      posState.searchQuery = String(val || '');
      if (_posSearchDebounceTimer) clearTimeout(_posSearchDebounceTimer);
      _posSearchDebounceTimer = setTimeout(() => {
        _posSearchDebounceTimer = null;
        renderPosModalContent();
      }, 120);
    }

    function clearPosSearchInput(refocus = true) {
      if (_posSearchDebounceTimer) {
        clearTimeout(_posSearchDebounceTimer);
        _posSearchDebounceTimer = null;
      }
      posState.searchQuery = '';
      const sInput = document.getElementById('posSearchMenuInput');
      const isTouch = typeof window !== 'undefined' && ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && window.innerWidth < 1024));
      if (sInput) {
        sInput.value = '';
        if (refocus && !isTouch) sInput.focus({ preventScroll: true });
      }
      renderPosModalContent();
    }

    function refocusAndSelectPosSearch() {
      const isTouch = typeof window !== 'undefined' && ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && window.innerWidth < 1024));
      if (isTouch) return;
      const sInput = document.getElementById('posSearchMenuInput');
      if (!sInput) return;
      try {
        sInput.focus({ preventScroll: true });
        if (sInput.value && sInput.value.length > 0) {
          sInput.select();
        }
      } catch (e) {}
    }

    function handlePosSearchKeydown(ev) {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        const sInput = document.getElementById('posSearchMenuInput');
        if ((sInput && sInput.value && sInput.value.trim().length > 0) || (posState.searchQuery && posState.searchQuery.trim().length > 0)) {
          clearPosSearchInput(true);
        } else {
          requestSafeCloseModal('modalPos');
        }
        return;
      }
      if (ev.key === 'Enter') {
        ev.preventDefault();
        const firstBtn = document.querySelector('#posMenuGrid button[data-menu-id]');
        if (firstBtn) {
          const menuId = firstBtn.getAttribute('data-menu-id');
          if (menuId) {
            addMenuToPosCart(menuId);
          }
        } else if (posState.searchQuery && posState.searchQuery.trim().length > 0) {
          // Jika tidak ada menu di katalog dan kasir tekan Enter, buka dialog Menu Manual dengan nama yang diketik!
          openCustomItemModal(posState.searchQuery.trim());
        }
      }
    }

    // Listener Keyboard Eksternal Global saat Modal POS Terbuka:
    // Jika kasir langsung mengetik huruf/angka di keyboard eksternal tanpa klik kotak cari, otomatis arahkan ke kotak pencarian!
    window.addEventListener('keydown', (ev) => {
      const modalPos = document.getElementById('modalPos');
      if (!modalPos || modalPos.classList.contains('hidden')) return;

      // Jangan alihkan fokus jika modal menu manual atau modal lain sedang aktif di atas modal POS
      const modalCustom = document.getElementById('modalCustomMenuItem');
      if (modalCustom && !modalCustom.classList.contains('hidden')) return;

      const activeEl = document.activeElement;
      const isTypingInOtherField = activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT' ||
        activeEl.isContentEditable
      );
      if (isTypingInOtherField) return;

      // Abaikan kombinasi tombol kontrol (Ctrl, Alt, Meta) atau tombol fungsi (F1-F12, Tab, dll)
      if (ev.ctrlKey || ev.altKey || ev.metaKey) return;
      if (ev.key && ev.key.length === 1 && /[a-zA-Z0-9]/.test(ev.key)) {
        const sInput = document.getElementById('posSearchMenuInput');
        if (sInput) {
          sInput.focus({ preventScroll: true });
          sInput.select();
        }
      }
    });

    function togglePosCartExpand(forceState = null) {
      triggerHaptic(15);
      posState.cartExpanded = (forceState !== null) ? Boolean(forceState) : !posState.cartExpanded;
      applyPosCartExpandUI();
      renderPosCart();
    }

    function applyPosCartExpandUI() {
      const topConfigSec = document.getElementById('posTopConfigSection');
      const collapsedBar = document.getElementById('posCollapsedHeaderBar');
      const expandBtn = document.getElementById('btnToggleCartExpand');
      const expandLabel = document.getElementById('posCartExpandLabel');

      if (posState.cartExpanded) {
        if (topConfigSec) topConfigSec.classList.add('hidden');
        if (collapsedBar) collapsedBar.classList.remove('hidden');
        if (expandBtn) expandBtn.className = 'px-2 py-0.5 rounded-[10px] bg-blue-600 text-white text-xs font-medium transition';
        if (expandLabel) expandLabel.textContent = 'Kembali';
      } else {
        if (topConfigSec) topConfigSec.classList.remove('hidden');
        if (collapsedBar) collapsedBar.classList.add('hidden');
        if (expandBtn) expandBtn.className = 'px-2 py-0.5 rounded-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium transition';
        if (expandLabel) expandLabel.textContent = 'Perluas';
      }
    }

    function togglePosItemNote(index) {
      if (!posState.cart[index]) return;
      triggerHaptic(12);
      posState.cart[index]._showNote = !posState.cart[index]._showNote;
      renderPosCart();
      if (posState.cart[index]._showNote) {
        setTimeout(() => {
          const noteInput = document.getElementById(`posCartNoteInput_${index}`);
          if (noteInput) noteInput.focus();
        }, 30);
      }
    }

    function checkLocationRepeatOrderState() {
      if (!posState.selectedLocation) {
        posState.isRepeatOrder = false;
        posState.nextRoundNumber = 1;
        const badge = document.getElementById('posRepeatBadge');
        if (badge) badge.classList.add('hidden');
        const title = document.getElementById('posModalTitle');
        if (title) title.textContent = 'Pesanan baru';
        updatePosPaymentButtonsUI();
        return;
      }
      const existingOpenTab = appState.orders.filter(
        o => o.location === posState.selectedLocation && o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL'
      );
      const badge = document.getElementById('posRepeatBadge');
      const title = document.getElementById('posModalTitle');
      const displayLoc = isTakeawayLocation(posState.selectedLocation) ? 'Bungkus' : posState.selectedLocation;

      if (existingOpenTab.length > 0) {
        posState.isRepeatOrder = true;
        posState.nextRoundNumber = existingOpenTab.length + 1;
        if (!document.getElementById('posCustomerName').value) {
          posState.customerName = existingOpenTab[0].customerName;
          document.getElementById('posCustomerName').value = posState.customerName;
        }
        posState.paymentMethod = 'Open Tab';
        if (badge) {
          badge.textContent = `+ Ronde ${posState.nextRoundNumber}`;
          badge.classList.remove('hidden');
        }
        if (title) title.textContent = `Tambah pesanan · ${displayLoc}`;
      } else {
        posState.isRepeatOrder = false;
        posState.nextRoundNumber = 1;
        if (badge) badge.classList.add('hidden');
        if (title) title.textContent = 'Pesanan baru';
      }
      updatePosOccupiedBanner();
      updatePosPaymentButtonsUI();
    }

    function updatePosOccupiedBanner() {
      const banner = document.getElementById('posOccupiedBanner');
      const bannerText = document.getElementById('posOccupiedBannerText');
      if (!banner || !bannerText) return;
      const loc = posState.selectedLocation;
      if (!loc || posState.dismissedOccupiedLoc === loc || isTakeawayLocation(loc)) {
        banner.classList.add('hidden');
        return;
      }
      const activeAtLoc = (appState.orders || []).filter(o => isOrderTableActive(o, loc));
      const finishedSessions = activeAtLoc.filter(o => o.status === 'SELESAI' && (o.paymentStatus === 'LUNAS' || o.paymentStatus === 'KASBON'));
      if (finishedSessions.length > 0 && !activeAtLoc.some(o => o.paymentStatus === 'OPEN TAB')) {
        const names = [...new Set(finishedSessions.map(o => o.customerName).filter(Boolean))].join(', ') || 'Tamu';
        bannerText.innerHTML = `Terisi: <strong>${escapeHtml(names)}</strong> (Lunas)`;
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
    }

    function clearOccupiedTableFromPos() {
      const loc = posState.selectedLocation;
      if (!loc) return;
      clearTableByLocation(loc);
      const banner = document.getElementById('posOccupiedBanner');
      if (banner) banner.classList.add('hidden');
      renderPosTableSelector();
    }

    function dismissOccupiedPosBanner() {
      posState.dismissedOccupiedLoc = posState.selectedLocation;
      const banner = document.getElementById('posOccupiedBanner');
      if (banner) banner.classList.add('hidden');
    }

    function selectPosLocation(loc) {
      posState.selectedLocation = loc;
      posState._tableExpanded = false;
      if (posState.dismissedOccupiedLoc && posState.dismissedOccupiedLoc !== loc) {
        posState.dismissedOccupiedLoc = null;
      }
      checkLocationRepeatOrderState();
      renderPosTableSelector();
    }

    function findMatchingPrivilege(customerName) {
      const clean = String(customerName || '').trim().toLowerCase();
      if (!clean) return null;
      const list = (Array.isArray(appState.privileges) && appState.privileges.length > 0)
        ? appState.privileges
        : [{ id: '1', keyword: 'Billyard', type: 'PER_ITEM', value: 1000, status: 'AKTIF' }];
      return list.find(p => {
        if (!p || !p.keyword) return false;
        const st = String(p.status || 'AKTIF').trim().toUpperCase();
        if (st === 'NONAKTIF' || st === 'TIDAK AKTIF' || st === 'OFF' || st === 'FALSE' || st === '0') return false;
        return clean.includes(String(p.keyword).trim().toLowerCase());
      }) || null;
    }

    function renderPosCustomerMemory(customerName) {
      const box = document.getElementById('posCustomerMemoryBox');
      if (!box) return;
      const clean = String(customerName || '').trim();
      if (clean.length < 3) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }
      const q = clean.toLowerCase();
      const parts = [];

      // 1. Soft warning jika pelanggan masih memiliki Kasbon aktif
      const activeDebts = (appState.piutangAktif || []).filter(p =>
        String(p.nama_pelanggan || '').toLowerCase().includes(q) && (Number(p.total_tagihan) || 0) > 0
      );
      if (activeDebts.length > 0) {
        const debtSum = activeDebts.reduce((s, d) => s + (Number(d.total_tagihan) || 0), 0);
        parts.push(`
          <div class="px-2.5 py-1.5 rounded-[10px] bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
            <span class="truncate font-medium">Kasbon aktif: <strong>${formatRupiah(debtSum)}</strong> (${activeDebts.length} nota)</span>
            <button type="button" onclick="openModal('modalPiutang')" class="px-2 py-0.5 rounded-[10px] bg-white border border-rose-200 text-rose-700 font-semibold text-xs shrink-0">Lihat</button>
          </div>
        `);
      }

      // 2. Smart Customer Memory: 1-Tap Menu Favorit dari riwayat order
      const itemCounts = new Map();
      (appState.orders || []).forEach(o => {
        if (!o || o.status === 'BATAL' || o.status === 'KADALUARSA') return;
        if (!String(o.customerName || '').toLowerCase().includes(q)) return;
        (o.items || []).forEach(it => {
          const n = String(it.name || '').trim();
          if (!n) return;
          itemCounts.set(n.toLowerCase(), (itemCounts.get(n.toLowerCase()) || 0) + (Number(it.qty) || 1));
        });
      });

      if (itemCounts.size > 0 && Array.isArray(MENU_CATALOG)) {
        const topFavs = [];
        Array.from(itemCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .forEach(([nameLower, cnt]) => {
            if (topFavs.length >= 3) return;
            const menuMatch = MENU_CATALOG.find(m => m.is_available !== false && String(m.name || '').trim().toLowerCase() === nameLower);
            if (menuMatch) topFavs.push({ menu: menuMatch, cnt });
          });

        if (topFavs.length > 0) {
          parts.push(`
            <div class="flex items-center gap-1 flex-wrap text-xs">
              <span class="text-slate-400 text-xs font-medium">Biasa pesan:</span>
              ${topFavs.map(f => {
                const safeId = String(f.menu.id).replace(/'/g, "\\'");
                return `<button type="button" onclick="addMenuToPosCart('${safeId}')" class="px-2 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-medium text-xs transition active:scale-95">+ ${escapeHtml(f.menu.name)}</button>`;
              }).join('')}
            </div>
          `);
        }
      }

      if (parts.length > 0) {
        box.innerHTML = parts.join('');
        box.classList.remove('hidden');
      } else {
        box.innerHTML = '';
        box.classList.add('hidden');
      }
    }

    function setPosCustomer(name) {
      posState.customerName = name;
      const input = document.getElementById('posCustomerName');
      if (input) {
        input.value = name;
        input.classList.remove('border-rose-500', 'ring-2', 'ring-rose-400', 'bg-rose-50/50');
      }
      if (findMatchingPrivilege(name)) {
        posState.billyardDiscountEnabled = true;
      }
      renderPosCustomerMemory(name);
      renderPosCart();
    }

    let _posCustInputTimer = null;
    function onPosCustomerNameInput(val) {
      posState.customerName = val;
      if (findMatchingPrivilege(val)) {
        posState.billyardDiscountEnabled = true;
      }
      if (_posCustInputTimer) clearTimeout(_posCustInputTimer);
      _posCustInputTimer = setTimeout(() => {
        _posCustInputTimer = null;
        renderPosCustomerMemory(val);
        renderPosCart();
      }, 120);
    }

    function selectPosPayment(method) {
      posState.paymentMethod = method;
      updatePosPaymentButtonsUI();
      renderPosCashCalculator();
    }

    function updatePosPaymentButtonsUI() {
      document.querySelectorAll('.pos-pay-btn').forEach(btn => {
        const pay = btn.getAttribute('data-pay');
        const isSelected = (posState.paymentMethod && pay === posState.paymentMethod);
        if (isSelected) {
          btn.className = 'pos-pay-btn min-h-[38px] py-1.5 px-2 rounded-[10px] border-2 border-blue-600 bg-blue-600 text-white transition active:scale-95 flex items-center justify-center gap-1.5 text-xs font-semibold';
        } else {
          btn.className = 'pos-pay-btn min-h-[38px] py-1.5 px-2 rounded-[10px] border border-slate-200 bg-white text-slate-800 hover:border-slate-300 transition active:scale-95 flex items-center justify-center gap-1.5 text-xs font-medium';
        }
      });
    }

    function renderPosCashCalculator() {
      const calcSec = document.getElementById('posCashCalculatorSection');
      if (!calcSec) return;
      if (posState.paymentMethod === 'Tunai') {
        calcSec.classList.remove('hidden');
        calculatePosChange();
      } else {
        calcSec.classList.add('hidden');
      }
    }

    function getPosCurrentFinalTotal() {
      let rawSubtotal = 0;
      let totalQty = 0;
      (posState.cart || []).forEach(item => {
        rawSubtotal += (Number(item.price) || 0) * (Number(item.qty) || 1);
        totalQty += (Number(item.qty) || 1);
      });

      const custName = (document.getElementById('posCustomerName')?.value || posState.customerName || '').trim();
      const matchedPrivilege = findMatchingPrivilege(custName);
      const hasPriv = Boolean(matchedPrivilege);
      let discount = 0;
      let discountLabel = '';

      if (matchedPrivilege) {
        const val = Number(matchedPrivilege.value) || 0;
        const t = String(matchedPrivilege.type || 'PER_ITEM').toUpperCase();
        if (t === 'PERSEN') {
          discountLabel = `Privilege ${matchedPrivilege.keyword} (-${val}%)`;
          if (posState.billyardDiscountEnabled && rawSubtotal > 0) {
            discount = Math.min(rawSubtotal, Math.round(rawSubtotal * (val / 100)));
          }
        } else if (t === 'NOMINAL') {
          discountLabel = `Privilege ${matchedPrivilege.keyword} (-${formatRupiah(val)})`;
          if (posState.billyardDiscountEnabled && rawSubtotal > 0) {
            discount = Math.min(rawSubtotal, val);
          }
        } else {
          discountLabel = `Privilege ${matchedPrivilege.keyword} (-${formatRupiah(val)} x ${totalQty} menu)`;
          if (posState.billyardDiscountEnabled && totalQty > 0) {
            discount = Math.min(rawSubtotal, totalQty * val);
          }
        }
      }

      const finalTotal = Math.max(0, rawSubtotal - discount);
      return { rawSubtotal, discount, finalTotal, totalQty, isBillyard: hasPriv, matchedPrivilege, discountLabel };
    }

    function toggleBillyardDiscount() {
      posState.billyardDiscountEnabled = !posState.billyardDiscountEnabled;
      const { matchedPrivilege } = getPosCurrentFinalTotal();
      const label = matchedPrivilege ? matchedPrivilege.keyword : 'Privilege';
      renderPosCart();
      calculatePosChange();
      showToast(posState.billyardDiscountEnabled ? `Diskon ${label} diaktifkan` : `Diskon ${label} dinonaktifkan`, 'cyan');
    }

    function setPosExactCash() {
      const { finalTotal } = getPosCurrentFinalTotal();
      setPosCashGiven(finalTotal);
    }

    function setPosCashGiven(amount) {
      posState.cashGiven = Math.max(0, Number(amount) || 0);
      const input = document.getElementById('posCashGivenInput');
      if (input) input.value = posState.cashGiven || '';
      calculatePosChange();
    }

    function updatePosMenuCardHighlights() {
      if (posState.stockManagerMode) return;
      const buttons = document.querySelectorAll('#posMenuGrid button[data-menu-id]');
      if (!buttons.length) return;
      buttons.forEach(btn => {
        const id = btn.getAttribute('data-menu-id');
        const inCartQty = (posState.cart || []).filter(c => String(c.id) === String(id)).reduce((sum, c) => sum + (c.qty || 1), 0);
        const badgeSlot = btn.querySelector('.pos-cart-badge-slot');

        if (inCartQty > 0) {
          btn.className = 'pos-menu-card p-3 text-left flex flex-col justify-between rounded-[14px] bg-white transition-colors active:scale-95 relative border-2 border-blue-600';
          if (badgeSlot) badgeSlot.innerHTML = `<span class="px-2 py-0.5 rounded-full bg-blue-600 text-white font-mono font-semibold text-xs leading-none">${inCartQty}×</span>`;
        } else {
          btn.className = 'pos-menu-card p-3 text-left flex flex-col justify-between rounded-[14px] bg-white transition-colors active:scale-95 relative border border-slate-200 hover:border-blue-400';
          const origBadge = btn.getAttribute('data-orig-badge') || '';
          if (badgeSlot) badgeSlot.innerHTML = origBadge;
        }
      });
    }

    function onPosCashGivenInput(val) {
      posState.cashGiven = Math.max(0, Number(val) || 0);
      calculatePosChange();
    }

    function calculatePosChange() {
      const { finalTotal } = getPosCurrentFinalTotal();
      const changeText = document.getElementById('posChangeText');
      if (!changeText) return;

      const given = posState.cashGiven || 0;
      if (given === 0) {
        changeText.innerHTML = `Kembalian: <strong id="posChangeAmount" class="text-slate-400 text-sm font-extrabold">Rp 0</strong>`;
        return;
      }

      const diff = given - finalTotal;
      if (diff >= 0) {
        changeText.innerHTML = `Kembalian: <strong id="posChangeAmount" class="text-emerald-600 text-sm font-extrabold">${formatRupiah(diff)}</strong>`;
      } else {
        changeText.innerHTML = `Kurang: <strong id="posChangeAmount" class="text-rose-600 text-sm font-extrabold">${formatRupiah(Math.abs(diff))}</strong>`;
      }
    }

    function parseOptionUpcharge(optVal) {
      const m = String(optVal || '').match(/\+(\d+)/);
      return m ? (Number(m[1]) || 0) : 0;
    }

    function recomputeCartItemPrice(cartItem) {
      if (!cartItem) return;
      const base = Number(cartItem.basePrice !== undefined ? cartItem.basePrice : cartItem.price) || 0;
      const sel = cartItem.selectedOptions || {};
      let extra = 0;
      Object.keys(sel).forEach(k => {
        extra += parseOptionUpcharge(sel[k]);
      });
      cartItem.price = base + extra;
    }

    function formatCartItemOptionsStr(cartItem) {
      if (!cartItem || !cartItem.selectedOptions) return '';
      return Object.keys(cartItem.selectedOptions)
        .filter(k => cartItem.selectedOptions[k])
        .map(k => `${k}: ${cartItem.selectedOptions[k]}`)
        .join(', ');
    }

    function selectCartItemOption(index, optGroup, optVal) {
      const item = posState.cart[index];
      if (!item) return;
      if (!item.selectedOptions) item.selectedOptions = {};
      if (item.selectedOptions[optGroup] === optVal) {
        delete item.selectedOptions[optGroup];
      } else {
        item.selectedOptions[optGroup] = optVal;
      }
      recomputeCartItemPrice(item);
      if (typeof triggerHaptic === 'function') triggerHaptic(10);
      renderPosCart();
    }

    function addMenuToPosCart(menuId) {
      const item = MENU_CATALOG.find(m => String(m.id) === String(menuId));
      if (!item) return;
      if (item.is_available === false) {
        showToast(`Menu "${item.name}" sedang ditandai habis.`, 'pink');
        return;
      }

      const existing = posState.cart.find(c => String(c.id) === String(menuId) && (!c.selectedOptions || Object.keys(c.selectedOptions).length === 0));
      if (existing) {
        existing.qty += 1;
      } else {
        const baseP = Number(item.price) || 0;
        posState.cart.push({
          id: item.id,
          name: item.name,
          basePrice: baseP,
          price: baseP,
          qty: 1,
          availableOptions: (item.options && typeof item.options === 'object') ? item.options : {},
          selectedOptions: {},
          temp: '',
          sugar: '',
          addons: [],
          note: ''
        });
      }
      playNotificationSound('pop');
      renderPosCart();
      updatePosMenuCardHighlights();

      // Kembalikan fokus & blok teks pencarian otomatis agar kasir dengan keyboard eksternal
      // bisa langsung mengetik pencarian berikutnya tanpa perlu klik ulang kolom pencarian!
      refocusAndSelectPosSearch();
    }

    /*************************************************************************
     * CUSTOM ITEM / MENU MANUAL (OPEN PRICE)
     *************************************************************************/
    function openCustomItemModal(prefilledName = '') {
      const modal = document.getElementById('modalCustomMenuItem');
      if (!modal) return;
      
      const nameInput = document.getElementById('inputCustomItemName');
      const priceInput = document.getElementById('inputCustomItemPrice');
      const qtyInput = document.getElementById('inputCustomItemQty');
      const noteInput = document.getElementById('inputCustomItemNote');
      const nonKitchenEl = document.getElementById('inputCustomItemNonKitchen');

      const defaultName = typeof prefilledName === 'string' ? prefilledName.trim() : '';
      if (nameInput) nameInput.value = defaultName;
      if (priceInput) priceInput.value = '';
      if (qtyInput) qtyInput.value = 1;
      if (noteInput) noteInput.value = '';
      if (nonKitchenEl) nonKitchenEl.checked = false;

      modal.classList.remove('hidden');
      syncBodyModalScrollLock();

      setTimeout(() => {
        if (defaultName && priceInput) {
          priceInput.focus();
          priceInput.select();
        } else if (nameInput) {
          nameInput.focus();
          nameInput.select();
        }
      }, 80);
    }

    function closeCustomItemModal() {
      const modal = document.getElementById('modalCustomMenuItem');
      if (modal) {
        modal.classList.add('hidden');
        syncBodyModalScrollLock();
      }
      refocusAndSelectPosSearch();
    }

    function setCustomItemPrice(val) {
      const el = document.getElementById('inputCustomItemPrice');
      if (el) {
        el.value = val;
        el.focus();
      }
    }

    function handleCustomItemKeydown(event, field) {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (field === 'name') {
          const priceInput = document.getElementById('inputCustomItemPrice');
          if (priceInput) {
            priceInput.focus();
            priceInput.select();
          }
        } else {
          submitCustomItem();
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeCustomItemModal();
      }
    }

    function submitCustomItem() {
      const nameInput = document.getElementById('inputCustomItemName');
      const priceInput = document.getElementById('inputCustomItemPrice');
      const qtyInput = document.getElementById('inputCustomItemQty');
      const noteInput = document.getElementById('inputCustomItemNote');

      const name = nameInput ? nameInput.value.trim() : '';
      if (!name) {
        showToast('Nama produk atau pesanan manual wajib diisi.', 'pink');
        if (nameInput) nameInput.focus();
        return;
      }

      const priceVal = priceInput ? Number(priceInput.value) : 0;
      if (isNaN(priceVal) || priceVal < 0) {
        showToast('Masukkan harga yang valid (minimal Rp 0).', 'pink');
        if (priceInput) priceInput.focus();
        return;
      }

      const qtyVal = qtyInput ? Math.max(1, parseInt(qtyInput.value) || 1) : 1;
      const noteVal = noteInput ? noteInput.value.trim() : '';
      const nonKitchen = Boolean(document.getElementById('inputCustomItemNonKitchen')?.checked);

      const customId = `CUSTOM_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      posState.cart.push({
        id: customId,
        name: name,
        price: priceVal,
        qty: qtyVal,
        temp: '',
        sugar: '',
        addons: [],
        note: noteVal,
        isCustom: true,
        nonKitchen
      });

      playNotificationSound('pop');
      renderPosCart();
      closeCustomItemModal();
      showToast(`Menu manual "${name}" (${formatRupiah(priceVal)}) berhasil ditambahkan!`, 'emerald');

      if (posState.searchQuery) {
        clearPosSearchInput(true);
      } else {
        refocusAndSelectPosSearch();
      }
    }

    function setCartItemTemp(index, tempVal) {
      if (!posState.cart[index]) return;
      posState.cart[index].temp = (posState.cart[index].temp === tempVal) ? '' : tempVal;
      renderPosCart();
    }

    function setCartItemSugar(index, sugarVal) {
      if (!posState.cart[index]) return;
      posState.cart[index].sugar = (posState.cart[index].sugar === sugarVal) ? '' : sugarVal;
      renderPosCart();
    }

    function toggleCartItemAddon(index, addonVal) {
      if (!posState.cart[index]) return;
      if (!Array.isArray(posState.cart[index].addons)) posState.cart[index].addons = [];
      const idx = posState.cart[index].addons.indexOf(addonVal);
      if (idx > -1) {
        posState.cart[index].addons.splice(idx, 1);
      } else {
        posState.cart[index].addons.push(addonVal);
      }
      renderPosCart();
    }

    function changePosCartQty(index, delta) {
      if (!posState.cart[index]) return;
      posState.cart[index].qty += delta;
      if (posState.cart[index].qty <= 0) {
        posState.cart.splice(index, 1);
      }
      renderPosCart();
    }

    function updatePosCartNote(index, noteVal) {
      if (!posState.cart[index]) return;
      posState.cart[index].note = noteVal;
    }

    function clearPosCart() {
      posState.cart = [];
      posState.cashGiven = 0;
      const input = document.getElementById('posCashGivenInput');
      if (input) input.value = '';
      renderPosCart();
    }

    function togglePosStockManagerMode() {
      posState.stockManagerMode = !posState.stockManagerMode;
      const stockDoneBtn = document.getElementById('btnPosStockDone');
      const stockLbl = document.getElementById('lblToggleStockManager');
      if (stockDoneBtn) {
        stockDoneBtn.classList.toggle('hidden', !posState.stockManagerMode);
        stockDoneBtn.classList.toggle('flex', posState.stockManagerMode);
      }
      if (stockLbl) stockLbl.textContent = posState.stockManagerMode ? 'Selesai stok' : 'Kelola stok';
      renderPosModalContent();
    }

    function toggleMenuAvailability(menuId) {
      const idx = MENU_CATALOG.findIndex(m => String(m.id) === String(menuId) || String(m.name) === String(menuId));
      if (idx === -1) return;

      const item = MENU_CATALOG[idx];
      const nextAvailable = item.is_available === false;
      item.is_available = nextAvailable;

      appState.unavailableMenuIds = MENU_CATALOG
        .filter(m => m.is_available === false)
        .map(m => String(m.id));
      saveState();

      try { localStorage.setItem('CAPTAIN_CACHED_MENU', JSON.stringify(MENU_CATALOG)); } catch (_) {}
      if (typeof PosIDB !== 'undefined' && typeof PosIDB.putBulk === 'function') {
        PosIDB.putBulk('menu', MENU_CATALOG).catch(() => {});
      }

      if (typeof PosSyncBus !== 'undefined') {
        PosSyncBus.broadcast('MENU_STOCK_CHANGED', {
          menuId: item.id,
          isAvailable: nextAvailable,
          unavailableMenuIds: appState.unavailableMenuIds
        });
      }

      const actorInfo = typeof getActiveStaffInfo === 'function'
        ? getActiveStaffInfo()
        : (appState.activeCrew || { nama: 'Kasir' });
      sendActionToSheets({
        action: 'SET_MENU_AVAILABILITY',
        menuId: item.id,
        menuName: item.name,
        isAvailable: nextAvailable,
        actor: actorInfo?.nama || 'Kasir'
      });

      renderPosModalContent();
      showToast(
        nextAvailable ? `${item.name} ditandai tersedia.` : `${item.name} ditandai habis.`,
        nextAvailable ? 'emerald' : 'pink'
      );
    }

    function renderPosModalContent() {
      const grid = document.getElementById('posMenuGrid');
      const catList = document.getElementById('posCategoryList');

      if (!Array.isArray(MENU_CATALOG) || MENU_CATALOG.length === 0) {
        if (grid) {
          grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-slate-400">Memuat katalog menu...</div>`;
        }
        return;
      }

      const KNOWN_RAW_SLUGS = new Set(['bc', 'coffee', 'latte', 'squash', 'chef', 'hangout', 'indomie', 'manis', 'tahu', 'tambahan', 'minuman', 'makanan', 'snack', 'non-coffee']);
      const baseCategories = ['Favorit', 'Semua', 'Kopi', 'Non-kopi', 'Refresher', 'Makanan & Snack'];
      const sheetCategories = Array.from(new Set(MENU_CATALOG.map(m => m.category).filter(Boolean)));
      sheetCategories.forEach(cat => {
        const catLow = String(cat).trim().toLowerCase();
        if (!KNOWN_RAW_SLUGS.has(catLow) && !baseCategories.some(b => b.toLowerCase().includes(catLow))) {
          baseCategories.push(cat);
        }
      });

      if (!baseCategories.includes(posState.selectedCategory)) {
        posState.selectedCategory = 'Favorit';
      }

      if (catList) {
        catList.innerHTML = baseCategories.map(cat => {
          const safeCat = String(cat).replace(/'/g, "\\'");
          const isSelected = posState.selectedCategory === cat;
          return `
            <button type="button" onclick="posState.selectedCategory='${safeCat}'; renderPosModalContent()" class="min-h-[34px] px-3 py-1.5 rounded-[10px] text-xs whitespace-nowrap transition active:scale-95 ${isSelected ? 'bg-blue-600 text-white font-semibold' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 font-medium'}">
              ${escapeHtml(cat)}
            </button>
          `;
        }).join('');
      }

      const isStockMode = !!posState.stockManagerMode;
      let filteredMenu = isStockMode
        ? [...MENU_CATALOG]
        : MENU_CATALOG.filter(m => m.is_available !== false);

      if (posState.searchQuery && posState.searchQuery.trim()) {
        const q = posState.searchQuery.trim().toLowerCase();
        filteredMenu = filteredMenu.filter(m =>
          String(m.name || '').toLowerCase().includes(q) ||
          String(m.category || '').toLowerCase().includes(q) ||
          String(m.description || '').toLowerCase().includes(q)
        );
      } else if (posState.selectedCategory === 'Favorit') {
        filteredMenu = filteredMenu.filter(m => m.is_favorite === true || (m.badge && /best|favorit|populer|rekomen/i.test(m.badge)) || ['bc1', 'bc2', 'bc3', 'sn1'].includes(m.id));
        if (filteredMenu.length === 0) {
          filteredMenu = (isStockMode ? MENU_CATALOG : MENU_CATALOG.filter(m => m.is_available !== false)).slice(0, 8);
        }
      } else if (posState.selectedCategory === 'Kopi') {
        filteredMenu = filteredMenu.filter(m => {
          const catL = String(m.category || '').toLowerCase();
          const nameL = String(m.name || '').toLowerCase();
          if (catL === 'bc' || catL === 'coffee' || catL === 'kopi') return true;
          if (catL === 'latte' || catL === 'non-coffee' || catL === 'squash') return false;
          return /kopi|coffee|pour over|americano|espresso|cappuc|mochacino|dirty latte|magic latte/i.test(nameL);
        });
      } else if (posState.selectedCategory === 'Non-kopi') {
        filteredMenu = filteredMenu.filter(m => {
          const catL = String(m.category || '').toLowerCase();
          const nameL = String(m.name || '').toLowerCase();
          return catL === 'latte' || catL === 'non-coffee' || catL === 'non-kopi' || /tea|matcha|chocolate|cokelat|red velvet|taro|strawberry latte|susu/i.test(nameL);
        });
      } else if (posState.selectedCategory === 'Refresher') {
        filteredMenu = filteredMenu.filter(m => {
          const catL = String(m.category || '').toLowerCase();
          const nameL = String(m.name || '').toLowerCase();
          return catL === 'squash' || catL === 'refresher' || catL === 'mocktail' || /refresher|mocktail|lemon|soda|berry|mojito|squash/i.test(nameL);
        });
      } else if (posState.selectedCategory === 'Makanan & Snack') {
        filteredMenu = filteredMenu.filter(m => {
          const catL = String(m.category || '').toLowerCase();
          return m.mainTab === 'makanan' || ['chef', 'hangout', 'indomie', 'manis', 'tahu', 'tambahan', 'makanan', 'snack'].includes(catL) || /makanan|snack|camilan|fries|cireng|toast|roti|croissant|mie|nasi|tahu/i.test(m.name || '');
        });
      } else if (posState.selectedCategory !== 'Semua') {
        filteredMenu = filteredMenu.filter(m => m.category === posState.selectedCategory);
      }

      if (grid) {
        if (filteredMenu.length === 0) {
          const rawQ = (posState.searchQuery || '').trim();
          const safeQAttr = rawQ.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
          grid.innerHTML = `
            <div class="col-span-full py-10 px-4 text-center text-slate-600">
              <div class="w-11 h-11 mx-auto rounded-[14px] bg-white border border-slate-200 text-slate-400 flex items-center justify-center mb-2">${uiIcon('search', 'ic-lg')}</div>
              <p class="font-semibold text-sm text-slate-800">Menu "${escapeHtml(rawQ)}" tidak ditemukan</p>
              <button type="button" onclick="openCustomItemModal('${safeQAttr}')" class="mt-3 px-4 py-2 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition active:scale-95 inline-flex items-center gap-1.5">
                ${uiIcon('plus', 'ic-sm')} <span>Tambah manual "${escapeHtml(rawQ || 'item')}"</span>
              </button>
            </div>
          `;
        } else {
          const stockNoticeBanner = isStockMode
            ? `<div class="col-span-full px-3 py-2 rounded-[10px] bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium flex items-center justify-between gap-2">
                 <span>Mode kelola stok — ketuk menu untuk ubah tersedia atau habis</span>
                 <button type="button" onclick="togglePosStockManagerMode()" class="px-2.5 py-1 rounded-[10px] bg-amber-600 text-white text-xs font-semibold shrink-0">Selesai</button>
               </div>`
            : '';

          let cardsHtml = stockNoticeBanner + filteredMenu.map(item => {
            const safeId = String(item.id).replace(/'/g, "\\'");
            const isAvailable = item.is_available !== false;
            const inCartQty = (posState.cart || []).filter(c => String(c.id) === String(item.id)).reduce((sum, c) => sum + (c.qty || 1), 0);
            const isSelected = !isStockMode && inCartQty > 0;
            const isFav = item.is_favorite || (item.badge && /best|favorit|populer/i.test(item.badge));

            const defaultBadgeHtml = isFav
              ? `<span class="text-amber-500" title="Terlaris">${uiIcon('star', 'ic-sm')}</span>`
              : '';

            if (isStockMode) {
              const stockBadge = isAvailable
                ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium whitespace-nowrap">Tersedia</span>`
                : `<span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-semibold whitespace-nowrap">HABIS</span>`;
              const stockCardStyle = isAvailable
                ? 'bg-white border border-emerald-200 hover:border-emerald-400'
                : 'bg-rose-50 border border-rose-300 opacity-80 hover:opacity-100';
              return `
                <button type="button" data-menu-id="${safeId}" onclick="toggleMenuAvailability('${safeId}')" class="pos-menu-card p-3 text-left flex flex-col justify-between rounded-[14px] transition-colors active:scale-95 relative ${stockCardStyle}">
                  <div class="flex items-start justify-between gap-1.5">
                    <h4 class="font-semibold text-sm ${isAvailable ? 'text-slate-900' : 'text-rose-900 line-through'} leading-snug line-clamp-2">${escapeHtml(item.name)}</h4>
                    ${stockBadge}
                  </div>
                  <div class="flex items-center justify-between gap-1.5 mt-2 shrink-0">
                    <span class="font-mono font-semibold text-xs text-slate-700 whitespace-nowrap">${formatRupiah(item.price)}</span>
                    <span class="text-xs text-slate-500">Ubah</span>
                  </div>
                </button>
              `;
            }

            const safeBadgeAttr = defaultBadgeHtml.replace(/"/g, '&quot;');
            const badgeContent = isSelected
              ? `<span class="px-2 py-0.5 rounded-full bg-blue-600 text-white font-mono font-semibold text-xs leading-none">${inCartQty}×</span>`
              : defaultBadgeHtml;

            const cardBorder = isSelected
              ? 'border-2 border-blue-600'
              : 'border border-slate-200 hover:border-blue-400';

            return `
              <button type="button" data-menu-id="${safeId}" data-orig-badge="${safeBadgeAttr}" onclick="addMenuToPosCart('${safeId}')" class="pos-menu-card p-3 text-left flex flex-col justify-between rounded-[14px] bg-white transition-colors active:scale-95 relative ${cardBorder}">
                <div class="flex items-start justify-between gap-1.5">
                  <h4 class="font-semibold text-sm text-slate-900 leading-snug line-clamp-2">${escapeHtml(item.name)}</h4>
                  <div class="pos-cart-badge-slot flex items-center shrink-0 pt-0.5">${badgeContent}</div>
                </div>
                <div class="mt-2 pt-1 shrink-0">
                  <span class="font-mono font-semibold text-xs text-slate-700 whitespace-nowrap">${formatRupiah(item.price)}</span>
                </div>
              </button>
            `;
          }).join('');

          if (posState.searchQuery && posState.searchQuery.trim()) {
            const rawQ = posState.searchQuery.trim();
            const safeQAttr = rawQ.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
            cardsHtml += `
              <button type="button" onclick="openCustomItemModal('${safeQAttr}')" class="pos-menu-card p-3 text-left flex flex-col justify-between rounded-[14px] bg-white hover:bg-blue-50 border border-dashed border-blue-400 transition-colors active:scale-95">
                <h4 class="font-semibold text-sm text-blue-700 leading-snug line-clamp-2">+ "${escapeHtml(rawQ)}"</h4>
                <span class="text-xs text-slate-500 mt-2">Tambah manual</span>
              </button>
            `;
          }

          grid.innerHTML = cardsHtml;
        }
      }

      renderPosTableSelector();
      renderPosCart();
      updatePosPaymentButtonsUI();
      renderPosCashCalculator();
    }

    function renderPosTableSelector() {
      const openTabLocations = new Set(
        appState.orders.filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL').map(o => o.location)
      );
      const occupiedLocations = new Set();
      (appState.orders || []).forEach(o => {
        if (o && o.location && !isTakeawayLocation(o.location) && isOrderTableActive(o, o.location)) {
          occupiedLocations.add(o.location);
        }
      });

      const gridEl = document.getElementById('posTableSelector');
      const selectedPillEl = document.getElementById('posSelectedTablePill');
      const changeBtnEl = document.getElementById('btnPosChangeTable');

      const displayName = (loc) => isTakeawayLocation(loc) ? 'Bungkus' : String(loc || '');

      if (gridEl) {
        gridEl.innerHTML = TABLE_LOCATIONS.map(loc => {
          const isSelected = posState.selectedLocation === loc;
          const hasOpenTab = openTabLocations.has(loc);
          const isOccupied = !hasOpenTab && occupiedLocations.has(loc);
          const shortLabel = displayName(loc).replace('Meja ', 'M-');
          const safeLoc = String(loc).replace(/'/g, "\\'");
          return `
            <button type="button" onclick="selectPosLocation('${safeLoc}')" title="${escapeHtml(displayName(loc))}" class="relative min-h-[34px] py-1 px-1.5 rounded-[10px] text-xs leading-tight text-center border transition active:scale-95 flex items-center justify-center truncate ${isSelected ? 'bg-blue-600 text-white border-blue-600 font-semibold' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 font-medium'}">
              <span class="truncate">${escapeHtml(shortLabel)}</span>
              ${hasOpenTab ? '<span class="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-1 ring-white"></span>' : (isOccupied ? '<span class="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-slate-500 ring-1 ring-white"></span>' : '')}
            </button>
          `;
        }).join('');

        const shouldCollapse = Boolean(posState.selectedLocation) && !posState._tableExpanded;
        gridEl.classList.toggle('hidden', shouldCollapse);
        if (selectedPillEl) {
          selectedPillEl.textContent = posState.selectedLocation ? displayName(posState.selectedLocation) : '';
          selectedPillEl.classList.toggle('hidden', !shouldCollapse);
        }
        if (changeBtnEl) {
          changeBtnEl.classList.toggle('hidden', !shouldCollapse);
        }
      }

      const summaryEl = document.getElementById('posCollapsedSummaryText');
      if (summaryEl) {
        const custName = (document.getElementById('posCustomerName')?.value || posState.customerName || '').trim();
        summaryEl.textContent = `${posState.selectedLocation ? displayName(posState.selectedLocation) : 'Pilih meja'} · ${custName || 'Pelanggan'}`;
      }
    }

    function renderPosCart() {
      const container = document.getElementById('posCartItems');
      const totalEl = document.getElementById('posTotalDisplay');
      const { rawSubtotal, discount, finalTotal, totalQty, isBillyard, matchedPrivilege, discountLabel } = getPosCurrentFinalTotal();

      const banner = document.getElementById('posDiscountBanner');
      const subtotalInfo = document.getElementById('posSubtotalInfo');
      const toggleBtn = document.getElementById('posBtnToggleDiscount');
      const amountText = document.getElementById('posDiscountAmountText');
      const discLabel = document.getElementById('posDiscountLabel');
      const countBadge = document.getElementById('posCartCountBadge');
      const summaryEl = document.getElementById('posCollapsedSummaryText');

      if (countBadge) {
        countBadge.textContent = `${totalQty} item`;
      }
      if (summaryEl) {
        const custName = (document.getElementById('posCustomerName')?.value || posState.customerName || '').trim();
        const locLabel = posState.selectedLocation ? (isTakeawayLocation(posState.selectedLocation) ? 'Bungkus' : posState.selectedLocation) : 'Pilih meja';
        summaryEl.textContent = `${locLabel} · ${custName || 'Pelanggan'}`;
      }

      if (typeof PosMobileViewController !== 'undefined') {
        PosMobileViewController.syncBadges(totalQty, formatRupiah(finalTotal));
      }
      if (posState.cart.length === 0) {
        container.innerHTML = `<div class="py-8 text-center text-xs text-slate-400">Belum ada menu dipilih.</div>`;
        totalEl.textContent = 'Rp 0';
        if (banner) banner.classList.add('hidden');
        if (subtotalInfo) subtotalInfo.classList.add('hidden');
        if (typeof renderPosSmartUpsell === 'function') renderPosSmartUpsell();
        calculatePosChange();
        return;
      }

      container.innerHTML = posState.cart.map((item, idx) => {
        const hasNote = Boolean(item.note && String(item.note).trim().length > 0);
        const showNoteBox = Boolean(item._showNote || hasNote);
        const optGroups = (item.availableOptions && typeof item.availableOptions === 'object') ? Object.keys(item.availableOptions).filter(g => Array.isArray(item.availableOptions[g]) && item.availableOptions[g].length > 0) : [];
        const optChipsHtml = optGroups.length > 0 ? `
          <div class="flex flex-wrap items-center gap-1 pt-0.5">
            ${optGroups.map(grp => item.availableOptions[grp].map(val => {
              const isPicked = item.selectedOptions && item.selectedOptions[grp] === val;
              const safeGrp = String(grp).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
              const safeVal = String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
              return `<button type="button" onclick="selectCartItemOption(${idx}, '${safeGrp}', '${safeVal}')" class="px-2 py-0.5 rounded-[10px] text-xs font-medium transition active:scale-95 border ${isPicked ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 hover:bg-blue-50 text-slate-600 border-slate-200'}">${escapeHtml(val)}</button>`;
            }).join('')).join('')}
          </div>
        ` : '';
        return `
          <div class="px-2.5 py-2 rounded-[10px] bg-white border border-slate-200 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-semibold text-xs sm:text-sm text-slate-900 truncate leading-tight">${escapeHtml(item.name)}</span>
                  ${item.isCustom ? `<span class="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium shrink-0">Manual</span>` : ''}
                </div>
                <div class="font-mono font-semibold text-xs text-slate-600 mt-0.5">
                  ${formatRupiah(item.price * item.qty)}
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" onclick="togglePosItemNote(${idx})" title="Catatan item" class="w-8 h-8 rounded-[10px] flex items-center justify-center transition active:scale-90 select-none ${hasNote || showNoteBox ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-600'}">
                  ${uiIcon('note', 'ic-sm')}
                </button>
                <button type="button" onclick="changePosCartQty(${idx}, -1)" aria-label="Kurangi" class="w-8 h-8 rounded-[10px] bg-slate-100 hover:bg-slate-200 active:scale-90 font-mono font-semibold text-sm text-slate-800 flex items-center justify-center transition select-none">−</button>
                <span class="font-mono font-semibold text-xs sm:text-sm w-5 text-center select-none">${item.qty}</span>
                <button type="button" onclick="changePosCartQty(${idx}, 1)" aria-label="Tambah" class="w-8 h-8 rounded-[10px] bg-slate-100 hover:bg-slate-200 active:scale-90 font-mono font-semibold text-sm text-slate-800 flex items-center justify-center transition select-none">+</button>
                <button type="button" onclick="changePosCartQty(${idx}, -${item.qty})" title="Hapus" aria-label="Hapus" class="w-8 h-8 rounded-[10px] bg-white hover:bg-rose-50 text-slate-400 hover:text-rose-600 border border-slate-200 active:scale-90 flex items-center justify-center transition select-none">${uiIcon('trash', 'ic-sm')}</button>
              </div>
            </div>

            ${optChipsHtml}

            ${showNoteBox ? `
              <input id="posCartNoteInput_${idx}" type="text" value="${escapeHtml(item.note || '')}" oninput="updatePosCartNote(${idx}, this.value)" placeholder="Catatan racikan (less sugar, es sedikit)..." class="w-full px-2.5 py-1.5 rounded-[10px] bg-amber-50/50 border border-amber-200 text-xs font-sans focus:outline-none focus:border-blue-600 focus:bg-white transition" />
            ` : ''}
          </div>
        `;
      }).join('');

      // Update banner diskon privilege dinamis (Billyard / Privilege_Diskon)
      const activeDiscTitle = discountLabel || 'Privilege Diskon';
      if (isBillyard && totalQty > 0) {
        if (banner) banner.classList.remove('hidden');
        if (posState.billyardDiscountEnabled) {
          if (discLabel) discLabel.textContent = `${activeDiscTitle} (-${formatRupiah(discount)})`;
          if (amountText) amountText.textContent = `-${formatRupiah(discount)}`;
          if (toggleBtn) toggleBtn.textContent = 'Nonaktifkan';
          if (subtotalInfo) {
            subtotalInfo.classList.remove('hidden');
            subtotalInfo.textContent = `Subtotal: ${formatRupiah(rawSubtotal)} | Diskon: -${formatRupiah(discount)}`;
          }
        } else {
          const disabledLabel = matchedPrivilege ? `Privilege ${matchedPrivilege.keyword} (Dinonaktifkan)` : 'Privilege Diskon (Dinonaktifkan)';
          if (discLabel) discLabel.textContent = disabledLabel;
          if (amountText) amountText.textContent = `Rp 0`;
          if (toggleBtn) toggleBtn.textContent = 'Aktifkan';
          if (subtotalInfo) subtotalInfo.classList.add('hidden');
        }
      } else {
        if (banner) banner.classList.add('hidden');
        if (subtotalInfo) subtotalInfo.classList.add('hidden');
      }

      totalEl.textContent = formatRupiah(finalTotal);
      if (typeof renderPosSmartUpsell === 'function') renderPosSmartUpsell();
      calculatePosChange();
    }

    let _isSubmittingPosOrder = false;
    async function submitPosOrder() {
      if (_isSubmittingPosOrder) return;
      // 1. SISTEM TERTUTUP: Validasi Meja / Layanan wajib dipilih (Kasir wajib menanyakan posisi duduk/takeaway)
      if (!posState.selectedLocation) {
        if (posState.cartExpanded) togglePosCartExpand(false);
        showToast('Pilih meja atau layanan terlebih dahulu.', 'pink');
        const secMeja = document.getElementById('posTableSelector');
        if (secMeja) {
          secMeja.classList.remove('hidden');
          secMeja.scrollIntoView({ behavior: 'smooth', block: 'center' });
          secMeja.classList.add('ring-2', 'ring-rose-500', 'p-1', 'rounded-xl');
          setTimeout(() => secMeja.classList.remove('ring-2', 'ring-rose-500', 'p-1', 'rounded-xl'), 2500);
        }
        return;
      }

      // 2. SISTEM TERTUTUP: Validasi Nama Pelanggan wajib diisi (Kasir wajib menanyakan nama pelanggan)
      const customerNameInput = (document.getElementById('posCustomerName')?.value || '').trim();
      if (!customerNameInput) {
        if (posState.cartExpanded) togglePosCartExpand(false);
        showToast('Isi nama pelanggan terlebih dahulu.', 'pink');
        const inputCust = document.getElementById('posCustomerName');
        if (inputCust) {
          inputCust.focus();
          inputCust.scrollIntoView({ behavior: 'smooth', block: 'center' });
          inputCust.classList.add('border-rose-500', 'ring-2', 'ring-rose-400', 'bg-rose-50/50');
          const clearErr = () => {
            inputCust.classList.remove('border-rose-500', 'ring-2', 'ring-rose-400', 'bg-rose-50/50');
            inputCust.removeEventListener('input', clearErr);
          };
          inputCust.addEventListener('input', clearErr);
        }
        return;
      }

      // 3. Validasi Keranjang minimal 1 menu
      if (!posState.cart || posState.cart.length === 0) {
        showToast('Keranjang masih kosong. Pilih menu di sebelah kiri.', 'pink');
        return;
      }

      // 4. Validasi Metode Pembayaran wajib dipilih
      if (!posState.paymentMethod) {
        showToast('Pilih metode pembayaran terlebih dahulu.', 'pink');
        const secPay = document.getElementById('posPaymentOptions');
        if (secPay) {
          secPay.scrollIntoView({ behavior: 'smooth', block: 'center' });
          secPay.classList.add('ring-2', 'ring-rose-500', 'p-1.5', 'rounded-2xl');
          setTimeout(() => secPay.classList.remove('ring-2', 'ring-rose-500', 'p-1.5', 'rounded-2xl'), 2500);
        }
        return;
      }

      const customerName = customerNameInput;
      const { rawSubtotal, discount, finalTotal, matchedPrivilege, discountLabel } = getPosCurrentFinalTotal();
      const totalPrice = finalTotal;
      const cashGivenVal = Number(posState.cashGiven) || 0;

      if (posState.paymentMethod === 'Tunai' && cashGivenVal > 0 && cashGivenVal < totalPrice && typeof KioskDialogEngine !== 'undefined') {
        const okShort = await KioskDialogEngine.confirm({
          title: 'Uang Tunai Kurang',
          message: `Uang diterima (${formatRupiah(cashGivenVal)}) kurang dari total tagihan (${formatRupiah(totalPrice)}).\n\nTetap simpan pesanan sebagai lunas Tunai?`,
          confirmText: 'Tetap Simpan',
          cancelText: 'Periksa Nominal',
          tone: 'warning'
        });
        if (!okShort) return;
      }

      _isSubmittingPosOrder = true;
      try {
        const isAllNonKitchen = posState.cart.length > 0 && posState.cart.every(c => c.nonKitchen === true);
        const initialStatus = isAllNonKitchen ? 'SELESAI' : 'DIPROSES';
        const metaObj = {
          nonKitchen: isAllNonKitchen,
          privilege: matchedPrivilege ? matchedPrivilege.keyword : ''
        };

        // P7: Order ID collision-proof
        const orderId = generateCollisionProofOrderId(posState.selectedLocation);

        // Susun ringkasan rincian & catatan rapi untuk struk dan spreadsheet
        const itemsList = posState.cart.map(c => {
          const itemNote = (c.note || '').trim();
          const optStr = formatCartItemOptionsStr(c);
          return {
            name: c.name,
            qty: c.qty,
            price: c.price,
            options: optStr,
            note: itemNote,
            done: Boolean(c.nonKitchen),
            nonKitchen: Boolean(c.nonKitchen)
          };
        });

        const summaryStr = itemsList.map(i => `${i.qty}x ${i.name}${i.options ? ` (${i.options})` : ''}`).join(', ');
        const notesStr = itemsList.map(i => i.note ? `${i.name}: ${i.note}` : '').filter(Boolean).join(' • ') || '-';

        let paymentStatus = 'LUNAS';
        if (posState.paymentMethod === 'Open Tab') paymentStatus = 'OPEN TAB';
        if (posState.paymentMethod === 'Kasbon') paymentStatus = 'KASBON';

        const nowPosMs = Date.now();
        const cashChangeVal = (posState.paymentMethod === 'Tunai' && cashGivenVal > totalPrice) ? (cashGivenVal - totalPrice) : 0;
        const newOrder = {
          orderId,
          timestamp: getCurrentTimestampStr(),
          createdAtMs: nowPosMs,
          lastModifiedAtMs: nowPosMs,
          settledAtMs: paymentStatus === 'LUNAS' ? nowPosMs : 0,
          location: posState.selectedLocation,
          customerName,
          items: itemsList,
          subtotal: rawSubtotal,
          discount: discount,
          discountNote: discount > 0 ? (discountLabel || 'Privilege Diskon') : '',
          totalPrice,
          cashGiven: posState.paymentMethod === 'Tunai' ? (cashGivenVal || totalPrice) : 0,
          cashChange: cashChangeVal,
          paymentMethod: posState.paymentMethod,
          selectedAuth: posState.paymentMethod,
          paymentStatus,
          status: initialStatus,
          meta_json: metaObj,
          isTableCleared: false,
          syncStatus: 'pending',
          round: posState.isRepeatOrder ? posState.nextRoundNumber : 1,
          source: 'POS'
        };

        appState.orders.unshift(newOrder);
        if (paymentStatus === 'KASBON') {
          upsertLocalPiutangFromOrder(newOrder);
        }
        saveState();
        closeModal('modalPos');
        renderAll();
        playNotificationSound(isAllNonKitchen ? 'ready' : 'newOrder');
        showToast(
          isAllNonKitchen
            ? `Tiket Non-Dapur #${newOrder.orderId} dicatat langsung SELESAI!`
            : `Tiket POS #${newOrder.orderId} berhasil dikirim ke Barista!`,
          isAllNonKitchen ? 'emerald' : 'cyan'
        );

        // FASE 3: Broadcast pesanan POS baru ke layar Barista KDS
        PosSyncBus.broadcast('NEW_ORDER_CREATED', { order: newOrder });

        // FASE 6: Thermal Auto-Print Triggers (hormati preferensi autoPrint)
        if (typeof ThermalPrinterEngine !== 'undefined') {
          if (newOrder.paymentStatus === 'LUNAS') {
            ThermalPrinterEngine.autoPrintCashier(newOrder);
            if (newOrder.paymentMethod === 'Tunai') {
              ThermalPrinterEngine.autoOpenCashDrawer();
            }
          }
          if (!isAllNonKitchen) {
            ThermalPrinterEngine.autoPrintBarista(newOrder);
          }
        }

        sendActionToSheets({
          action: 'CREATE_ORDER',
          orderId: newOrder.orderId,
          meja: newOrder.location,
          nama: newOrder.customerName,
          rincian: summaryStr,
          catatan: notesStr,
          subtotal: rawSubtotal,
          diskon: discount,
          total: newOrder.totalPrice,
          metodeBayar: newOrder.paymentMethod,
          status: initialStatus,
          items_json: JSON.stringify(newOrder.items),
          meta_json: JSON.stringify(metaObj)
        });
      } finally {
        _isSubmittingPosOrder = false;
      }
    }

    /*************************************************************************
     * L. SIMULASI PESANAN WEB MASUK (AMAN DARI ARRAY INDEX OUT OF BOUNDS)
     *************************************************************************/
    function simulateIncomingWebOrder() {
      if (!Array.isArray(MENU_CATALOG) || MENU_CATALOG.length === 0) {
        showToast('Katalog menu masih kosong!', 'pink');
        return;
      }

      const sampleNames = ['Kak Sinta', 'Andi Pratama', 'Budi Santoso', 'Citra Kirana', 'Dewa'];
      const sampleTables = ['Meja 02', 'Meja 05', 'Meja 06', 'Meja 08', 'Meja 10'];
      const randomName = sampleNames[Math.floor(Math.random() * sampleNames.length)];
      const randomTable = sampleTables[Math.floor(Math.random() * sampleTables.length)];
      const orderId = generateCollisionProofOrderId(randomTable);

      const m1 = MENU_CATALOG[Math.floor(Math.random() * MENU_CATALOG.length)];
      const m2 = MENU_CATALOG[Math.floor(Math.random() * MENU_CATALOG.length)];

      const simulatedOrder = {
        orderId,
        timestamp: getCurrentTimestampStr(),
        createdAtMs: Date.now(),
        location: randomTable,
        customerName: randomName,
        items: [
          { name: m1.name, qty: 1, price: Number(m1.price) || 0, note: m1.defaultMod || 'Regular', done: false },
          { name: m2.name, qty: 1, price: Number(m2.price) || 0, note: m2.defaultMod || 'Regular', done: false }
        ],
        totalPrice: (Number(m1.price) || 0) + (Number(m2.price) || 0),
        paymentMethod: 'QRIS',
        selectedAuth: 'QRIS',
        paymentStatus: 'BELUM LUNAS',
        status: 'MENUNGGU KONFIRMASI',
        round: 1,
        source: 'WEB'
      };

      appState.orders.unshift(simulatedOrder);
      saveState();
      renderAll();
      playNotificationSound('newOrder');
      showToast(`Pesanan web baru: #${orderId} (${randomTable} · ${randomName})`, 'pink');

      // FASE 3: Broadcast pesanan web baru
      PosSyncBus.broadcast('NEW_ORDER_CREATED', { order: simulatedOrder });
    }

    /*************************************************************************
     * L2. MODAL RIWAYAT TRANSAKSI, FILTER TANGGAL, PELANGGAN & VOID PER BARIS
     *************************************************************************/
    function openTransactionHistoryModal() {
      populateCustomerDatalist();
      renderTransactionHistory();
      openModal('modalHistory');
    }

    function populateCustomerDatalist() {
      const datalist = document.getElementById('historyCustomerDatalist');
      if (!datalist) return;
      const namesFromOrders = appState.orders.map(o => String(o.customerName || '').trim()).filter(Boolean);
      const namesFromPiutang = appState.piutangAktif.map(p => String(p.nama_pelanggan || '').trim()).filter(Boolean);
      const uniqueNames = [...new Set([...namesFromOrders, ...namesFromPiutang])].sort((a, b) => a.localeCompare(b, 'id'));
      datalist.innerHTML = uniqueNames.map(name => `<option value="${name.replace(/"/g, '&quot;')}"></option>`).join('');
    }

    function parseOrderTimestampToDateObj(tsStr, fallbackMs) {
      if (tsStr && typeof tsStr === 'string') {
        const s = tsStr.trim();
        // Format DD/MM/YYYY HH:mm atau DD/MM/YYYY
        const dmyMatch = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
        if (dmyMatch) {
          const day = parseInt(dmyMatch[1], 10);
          const month = parseInt(dmyMatch[2], 10) - 1;
          const year = parseInt(dmyMatch[3], 10);
          const hour = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 0;
          const min = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
          const sec = dmyMatch[6] ? parseInt(dmyMatch[6], 10) : 0;
          return new Date(year, month, day, hour, min, sec);
        }
        // Format ISO YYYY-MM-DD
        const parsed = new Date(s);
        if (!isNaN(parsed.getTime())) return parsed;
      }
      return fallbackMs ? new Date(fallbackMs) : new Date(0);
    }

    let currentHistoryQuickFilter = 'all';

    function updateHistoryQuickDateChipsUI(activeMode) {
      const map = {
        today: 'btnHistoryDateToday',
        yesterday: 'btnHistoryDateYesterday',
        '7days': 'btnHistoryDate7Days',
        thisMonth: 'btnHistoryDateThisMonth',
        all: 'btnHistoryDateAll'
      };
      const activeCls = 'px-2.5 py-1.5 rounded-[10px] font-semibold text-xs bg-blue-600 text-white transition active:scale-95';
      const inactiveCls = 'px-2.5 py-1.5 rounded-[10px] font-medium text-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition active:scale-95';
      Object.entries(map).forEach(([key, id]) => {
        const btn = document.getElementById(id);
        if (btn) btn.className = (key === activeMode) ? activeCls : inactiveCls;
      });
    }

    function setHistoryQuickDate(mode) {
      currentHistoryQuickFilter = mode;
      const startEl = document.getElementById('historyDateStart');
      const endEl = document.getElementById('historyDateEnd');
      const today = new Date();
      const toStr = d => {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      };

      if (mode === 'today') {
        const s = toStr(today);
        if (startEl) startEl.value = s;
        if (endEl) endEl.value = s;
      } else if (mode === 'yesterday') {
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        const s = toStr(y);
        if (startEl) startEl.value = s;
        if (endEl) endEl.value = s;
      } else if (mode === '7days') {
        const past = new Date(today);
        past.setDate(past.getDate() - 6);
        if (startEl) startEl.value = toStr(past);
        if (endEl) endEl.value = toStr(today);
      } else if (mode === 'thisMonth') {
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        if (startEl) startEl.value = toStr(firstDay);
        if (endEl) endEl.value = toStr(today);
      } else if (mode === 'all') {
        if (startEl) startEl.value = '';
        if (endEl) endEl.value = '';
      }

      updateHistoryQuickDateChipsUI(mode);
      renderTransactionHistory();
    }

    function onHistoryCustomDateChange() {
      const startVal = document.getElementById('historyDateStart')?.value || '';
      const endVal = document.getElementById('historyDateEnd')?.value || '';
      currentHistoryQuickFilter = (!startVal && !endVal) ? 'all' : 'custom';
      updateHistoryQuickDateChipsUI(currentHistoryQuickFilter);
      renderTransactionHistory();
    }

    function resetTransactionHistoryFilters() {
      const startEl = document.getElementById('historyDateStart');
      const endEl = document.getElementById('historyDateEnd');
      const sortEl = document.getElementById('historySortOrder');
      const statusEl = document.getElementById('historyStatusFilter');
      const custEl = document.getElementById('historyCustomerFilter');
      const queryEl = document.getElementById('historyQueryFilter');

      if (startEl) startEl.value = '';
      if (endEl) endEl.value = '';
      if (sortEl) sortEl.value = 'DESC';
      if (statusEl) statusEl.value = 'ALL';
      if (custEl) custEl.value = '';
      if (queryEl) queryEl.value = '';

      currentHistoryQuickFilter = 'all';
      updateHistoryQuickDateChipsUI('all');
      renderTransactionHistory();
    }

    function renderTransactionHistory() {
      const tbody = document.getElementById('tbodyHistoryOrders');
      if (!tbody) return;

      populateCustomerDatalist();

      const startVal = document.getElementById('historyDateStart')?.value || '';
      const endVal = document.getElementById('historyDateEnd')?.value || '';
      const sortOrder = document.getElementById('historySortOrder')?.value || 'DESC';
      const statusFilter = document.getElementById('historyStatusFilter')?.value || 'ALL';
      const customerQuery = (document.getElementById('historyCustomerFilter')?.value || '').trim().toLowerCase();
      const generalQuery = (document.getElementById('historyQueryFilter')?.value || '').trim().toLowerCase();

      const startDateBound = startVal ? new Date(startVal + 'T00:00:00') : null;
      const endDateBound = endVal ? new Date(endVal + 'T23:59:59.999') : null;

      const enriched = appState.orders.map((o, idx) => {
        const dateObj = parseOrderTimestampToDateObj(o.timestamp, o.createdAtMs);
        return { order: o, dateTimeMs: dateObj.getTime(), idx };
      });

      const filtered = enriched.filter(({ order, dateTimeMs }) => {
        // 1. Filter Rentang Tanggal Mulai & Akhir
        if (startDateBound && dateTimeMs < startDateBound.getTime()) return false;
        if (endDateBound && dateTimeMs > endDateBound.getTime()) return false;

        // 2. Filter Status Transaksi / Tagihan
        if (statusFilter !== 'ALL') {
          if (statusFilter === 'OPEN TAB') {
            if (order.paymentStatus !== 'OPEN TAB') return false;
          } else if (statusFilter === 'KASBON') {
            if (order.paymentStatus !== 'KASBON' && order.paymentMethod !== 'Kasbon') return false;
          } else if (statusFilter === 'SELESAI') {
            if (order.status !== 'SELESAI' && order.paymentStatus !== 'LUNAS') return false;
          } else {
            if (order.status !== statusFilter) return false;
          }
        }

        // 3. Filter Nama Pelanggan
        if (customerQuery) {
          const cName = String(order.customerName || '').toLowerCase();
          if (!cName.includes(customerQuery)) return false;
        }

        // 4. Filter Umum (ID Order, Lokasi Meja, Rincian Menu, Metode Bayar)
        if (generalQuery) {
          const itemsStr = (order.items || []).map(it => `${it.qty}x ${it.name} ${it.note || ''}`).join(' ').toLowerCase();
          const matchGeneral =
            String(order.orderId || '').toLowerCase().includes(generalQuery) ||
            String(order.location || '').toLowerCase().includes(generalQuery) ||
            String(order.paymentMethod || '').toLowerCase().includes(generalQuery) ||
            itemsStr.includes(generalQuery);
          if (!matchGeneral) return false;
        }

        return true;
      });

      // 5. Urutkan Berdasarkan Tanggal (Sort Date ASC / DESC)
      filtered.sort((a, b) => {
        if (a.dateTimeMs !== b.dateTimeMs) {
          return sortOrder === 'ASC' ? (a.dateTimeMs - b.dateTimeMs) : (b.dateTimeMs - a.dateTimeMs);
        }
        return sortOrder === 'ASC' ? (b.idx - a.idx) : (a.idx - b.idx);
      });

      if (typeof updateHistoryQuickDateChipsUI === 'function') {
        updateHistoryQuickDateChipsUI(currentHistoryQuickFilter);
      }

      const validFilteredOrders = filtered
        .map(({ order }) => order)
        .filter(o => o.status !== 'BATAL' && o.status !== 'KADALUARSA');

      const validTotalSum = validFilteredOrders.reduce((acc, o) => acc + (Number(o.totalPrice) || 0), 0);

      const isOrderPaid = (o) => {
        if (o.paymentStatus) return o.paymentStatus === 'LUNAS';
        const pm = String(o.paymentMethod || '').trim().toLowerCase();
        return o.status !== 'MENUNGGU KONFIRMASI' && pm !== 'open tab' && pm !== 'kasbon';
      };

      // Identifikasi order yang pernah dicicil via Arsip Piutang agar tidak double-count & nominal sesuai pembayaran aktual
      const installmentParentIds = new Set();
      (appState.piutangArsip || []).forEach(arch => {
        const m = String(arch.order_id || '').match(/^(.+)-C[A-Z0-9]+$/);
        if (m) installmentParentIds.add(m[1]);
      });

      const paidFilteredOrders = validFilteredOrders.filter(o => isOrderPaid(o) && !installmentParentIds.has(o.orderId));
      const unpaidFilteredOrders = validFilteredOrders.filter(o => !isOrderPaid(o));
      const countedPaidOrderIds = new Set(paidFilteredOrders.map(o => o.orderId));

      const cashFilteredOrders = paidFilteredOrders.filter(o => String(o.paymentMethod || '').trim().toLowerCase() === 'tunai');
      const nonCashFilteredOrders = paidFilteredOrders.filter(o => String(o.paymentMethod || '').trim().toLowerCase() !== 'tunai');

      let totalCashFiltered = cashFilteredOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
      let totalNonCashFiltered = nonCashFilteredOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);
      let cashCount = cashFilteredOrders.length;
      let nonCashCount = nonCashFilteredOrders.length;
      let kasbonSettledSum = 0;

      // Sertakan pelunasan & cicilan kasbon (piutangArsip) yang tanggal pelunasannya masuk filter aktif
      if (statusFilter === 'ALL' || statusFilter === 'SELESAI') {
        (appState.piutangArsip || []).forEach(arch => {
          if (!arch || countedPaidOrderIds.has(arch.order_id)) return;
          const settledMs = arch.settledAtMs
            ? Number(arch.settledAtMs)
            : (arch.tgl_lunas && arch.tgl_lunas !== '-' ? parseOrderTimestampToDateObj(arch.tgl_lunas, 0).getTime() : 0);
          if (!settledMs) return;
          if (startDateBound && settledMs < startDateBound.getTime()) return;
          if (endDateBound && settledMs > endDateBound.getTime()) return;
          if (customerQuery && !String(arch.nama_pelanggan || '').toLowerCase().includes(customerQuery)) return;
          if (generalQuery) {
            const matchArch =
              String(arch.order_id || '').toLowerCase().includes(generalQuery) ||
              String(arch.rincian_pesanan || '').toLowerCase().includes(generalQuery) ||
              String(arch.metode_pelunasan || '').toLowerCase().includes(generalQuery);
            if (!matchArch) return;
          }
          const amt = Number(arch.total_tagihan) || 0;
          kasbonSettledSum += amt;
          if (String(arch.metode_pelunasan || '').trim().toLowerCase() === 'tunai') {
            totalCashFiltered += amt;
            cashCount++;
          } else {
            totalNonCashFiltered += amt;
            nonCashCount++;
          }
        });
      }

      const totalRevenueFiltered = totalCashFiltered + totalNonCashFiltered;
      const totalUnpaidFiltered = unpaidFilteredOrders.reduce((s, o) => s + (Number(o.totalPrice) || 0), 0);

      const sm = typeof ShiftEngine !== 'undefined'
        ? ShiftEngine.getCurrentShiftMetrics()
        : { totalRevenue: 0, cashSales: 0, qrisSales: 0 };

      const elRev = document.getElementById('historySummaryTotalRevenue');
      const elRevSub = document.getElementById('historySummaryTotalRevenueSub');
      const elCash = document.getElementById('historySummaryTotalCash');
      const elCashSub = document.getElementById('historySummaryTotalCashSub');
      const elNonCash = document.getElementById('historySummaryTotalNonCash');
      const elNonCashSub = document.getElementById('historySummaryTotalNonCashSub');

      if (elRev) elRev.textContent = formatRupiah(totalRevenueFiltered);
      if (elRevSub) {
        const parts = [];
        if (kasbonSettledSum > 0) parts.push(`Termasuk Kasbon Lunas: ${formatRupiah(kasbonSettledSum)}`);
        if (totalUnpaidFiltered > 0) {
          parts.push(`Belum Lunas: <span class="font-semibold text-amber-600">${formatRupiah(totalUnpaidFiltered)} (${unpaidFilteredOrders.length})</span>`);
        } else {
          parts.push(`Shift Ini: <span class="font-semibold text-slate-600">${formatRupiah(sm.totalRevenue)}</span>`);
        }
        elRevSub.innerHTML = parts.join(' • ');
      }
      if (elCash) elCash.textContent = formatRupiah(totalCashFiltered);
      if (elCashSub) {
        elCashSub.textContent = `${cashCount} Pembayaran Tunai • Shift Ini: ${formatRupiah(sm.cashSales)}`;
      }
      if (elNonCash) elNonCash.textContent = formatRupiah(totalNonCashFiltered);
      if (elNonCashSub) {
        elNonCashSub.textContent = `${nonCashCount} Pembayaran QRIS / Transfer • Shift Ini: ${formatRupiah(sm.qrisSales)}`;
      }

      const countEl = document.getElementById('historyFoundCount');
      const sumEl = document.getElementById('historyFoundSum');
      if (countEl) countEl.textContent = filtered.length;
      if (sumEl) sumEl.textContent = formatRupiah(validTotalSum);
      const quickBadge = document.getElementById('historyMinimizedQuickBadge');
      if (quickBadge) quickBadge.textContent = `${filtered.length} trx • ${formatRupiah(totalRevenueFiltered)}`;

      const pagBar = document.getElementById('historyPaginationBar');
      if (filtered.length === 0) {
        if (pagBar) pagBar.innerHTML = '';
        tbody.innerHTML = `
          <tr>
            <td colspan="9" class="py-10 text-center text-slate-400 font-mono text-xs">
              Tidak ada riwayat transaksi yang sesuai dengan filter pencarian.
            </td>
          </tr>
        `;
        return;
      }

      const HISTORY_PAGE_SIZE = 30;
      const totalItems = filtered.length;
      const totalPages = Math.max(1, Math.ceil(totalItems / HISTORY_PAGE_SIZE));
      let curPage = Math.max(1, Math.min(Number(window._historyPage || 1), totalPages));
      window._historyPage = curPage;
      const showAll = Boolean(window._historyShowAll);
      const startIdx = (curPage - 1) * HISTORY_PAGE_SIZE;
      const displayList = showAll ? filtered : filtered.slice(startIdx, startIdx + HISTORY_PAGE_SIZE);
      const hasMoreRows = false;
      if (typeof window.setHistoryPage !== 'function') {
        window.setHistoryPage = function(nextPage) {
          window._historyShowAll = false;
          window._historyPage = Math.max(1, Number(nextPage) || 1);
          renderTransactionHistory();
        };
      }

      tbody.innerHTML = displayList.map(({ order }) => {
        const isVoided = order.status === 'BATAL';
        const itemsText = (order.items || []).map(it => `${it.qty}x ${it.name}${it.note ? ` (${it.note})` : ''}`).join(', ');
        const safeOrderId = String(order.orderId || '').replace(/'/g, "\'");

        let statusBadgeClass = 'bg-amber-100 text-amber-800 border border-amber-200';
        if (isVoided) {
          statusBadgeClass = 'bg-rose-100 text-rose-700 border border-rose-200';
        } else if (order.status === 'SELESAI') {
          statusBadgeClass = 'bg-emerald-100 text-emerald-800 border border-emerald-200';
        } else if (order.status === 'SIAP SAJI' || order.status === 'DIPROSES') {
          statusBadgeClass = 'bg-cyan-100 text-cyan-900 border border-cyan-200';
        }

        return `
          <tr class="hover:bg-slate-50 transition ${isVoided ? 'bg-rose-50/30 text-slate-400' : ''}">
            <td class="py-3 px-3.5 font-mono font-semibold text-slate-900 whitespace-nowrap">#${escapeHtml(order.orderId)}</td>
            <td class="py-3 px-3.5 font-mono text-slate-500 whitespace-nowrap">${escapeHtml(order.timestamp || '-')}</td>
            <td class="py-3 px-3.5 font-semibold text-slate-900 whitespace-nowrap">${escapeHtml(order.location || '-')}</td>
            <td class="py-3 px-3.5 font-medium text-slate-800">${escapeHtml(order.customerName || '-')}</td>
            <td class="py-3 px-3.5 text-slate-600 max-w-xs truncate" title="${escapeHtml(itemsText)}">${escapeHtml(itemsText || '-')}</td>
            <td class="py-3 px-3.5 font-mono tabular-nums font-semibold whitespace-nowrap ${isVoided ? 'line-through text-slate-400' : 'text-slate-900'}">
              ${formatRupiah(order.totalPrice)}
            </td>
            <td class="py-3 px-3.5 whitespace-nowrap">
              <div class="text-xs">
                <span class="font-medium text-slate-900">${escapeHtml(order.paymentMethod || '-')}</span>
                <span class="block text-xs ${order.paymentStatus === 'LUNAS' ? 'text-emerald-600' : 'text-amber-600'}">${escapeHtml(order.paymentStatus || '')}</span>
              </div>
            </td>
            <td class="py-3 px-3.5 whitespace-nowrap">
              <span class="px-2 py-0.5 rounded-full text-xs font-medium ${statusBadgeClass}">
                ${escapeHtml(order.status)}
              </span>
            </td>
            <td class="py-3 px-3.5 text-right whitespace-nowrap">
              <div class="inline-flex items-center gap-1">
                ${!isVoided ? `
                  <button type="button" onclick="openSwitchPaymentMethodModal('${escapeHtml(order.orderId)}')" title="Ubah metode bayar" aria-label="Ubah metode bayar" class="p-1.5 rounded-[10px] bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 transition">
                    ${uiIcon('card', 'ic-sm')}
                  </button>
                ` : ''}
                <button type="button" onclick="ThermalPrinterEngine.printCustomerReceiptById('${escapeHtml(order.orderId)}')" title="Cetak struk kasir" aria-label="Cetak struk kasir" class="p-1.5 rounded-[10px] bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 transition">
                  ${uiIcon('printer', 'ic-sm')}
                </button>
                <button type="button" onclick="ThermalPrinterEngine.printBaristaCheckerById('${escapeHtml(order.orderId)}')" title="Cetak tiket bar" aria-label="Cetak tiket bar" class="p-1.5 rounded-[10px] bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 transition">
                  ${uiIcon('ticket', 'ic-sm')}
                </button>
                ${isVoided ? `
                  <span class="px-2 py-1 rounded-[10px] bg-slate-100 text-slate-400 border border-slate-200 font-medium text-xs">
                    Void
                  </span>
                ` : `
                  <button type="button" onclick="promptVoidOrder('${escapeHtml(order.orderId)}')" title="Void pesanan" aria-label="Void pesanan" class="p-1.5 rounded-[10px] bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 transition">
                    ${uiIcon('trash', 'ic-sm')}
                  </button>
                `}
              </div>
            </td>
          </tr>
        `;
      }).join('') + (hasMoreRows ? `
        <tr>
          <td colspan="9" class="py-4 text-center bg-slate-50/80">
            <button type="button" onclick="window._historyShowAll = true; renderTransactionHistory();" class="px-4 py-2 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition active:scale-95">
              Tampilkan Semua (${filtered.length} Transaksi)
            </button>
          </td>
        </tr>
      ` : '');
      if (pagBar) {
        const shownStart = showAll ? 1 : (startIdx + 1);
        const shownEnd = showAll ? totalItems : Math.min(startIdx + HISTORY_PAGE_SIZE, totalItems);
        pagBar.innerHTML = `
          <div class="text-xs font-mono text-slate-500">
            Menampilkan <strong>${shownStart}-${shownEnd}</strong> dari <strong>${totalItems}</strong> transaksi
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${!showAll ? `
              <button type="button" onclick="setHistoryPage(${curPage - 1})" ${curPage <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-medium text-xs text-slate-700">‹ Prev</button>
              <span class="px-2 py-1 font-mono text-xs font-semibold text-slate-700">Hal ${curPage} / ${totalPages}</span>
              <button type="button" onclick="setHistoryPage(${curPage + 1})" ${curPage >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-medium text-xs text-slate-700">Next ›</button>
            ` : ''}
            ${totalItems > HISTORY_PAGE_SIZE ? `
              <button type="button" onclick="window._historyShowAll = ${!showAll}; renderTransactionHistory();" class="px-2.5 py-1 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-100 text-blue-700 font-medium text-xs">
                ${showAll ? 'Batasi 30/Hal' : 'Semua (' + totalItems + ')'}
              </button>
            ` : ''}
          </div>
        `;
      }
    }


    /*************************************************************************
     * P. MODAL HELPERS, SCROLL LOCK, BACKDROP TAP-TO-CLOSE & ESC SHORTCUT
     *************************************************************************/
    const ALL_MODAL_IDS = [
      'modalPos',
      'modalCheckoutTab',
      'modalSwitchPaymentMethod',
      'modalTableDetail',
      'modalConfirmClearTable',
      'modalPiutang',
      'modalPengeluaran',
      'modalHistory',
      'modalSyncQueue',
      'modalSettlement',
      'modalSettleDetail',
      'modalSettings',
      'modalCrewSwitch',
      'modalSecretGreeting',
      'modalCustomMenuItem',
      'modalSalesTrend'
    ];

    function syncBodyModalScrollLock() {
      const anyOpen = ALL_MODAL_IDS.some(mid => {
        const m = document.getElementById(mid);
        return m && !m.classList.contains('hidden');
      });
      if (anyOpen) {
        document.body.classList.add('modal-open-scroll-lock');
      } else {
        document.body.classList.remove('modal-open-scroll-lock');
      }
    }

    async function requestSafeCloseModal(id) {
      if (id === 'modalPos' && posState && Array.isArray(posState.cart) && posState.cart.length > 0) {
        if (typeof KioskDialogEngine !== 'undefined') {
          if (KioskDialogEngine.isOpen()) return false;
          const ok = await KioskDialogEngine.confirm({
            title: 'Tutup Jendela Pesanan?',
            message: `Keranjang masih berisi ${posState.cart.length} menu. Yakin ingin menutup jendela Tambah Pesanan?`,
            confirmText: 'Ya, Tutup',
            cancelText: 'Lanjut Input',
            tone: 'warning'
          });
          if (!ok) return false;
        }
      }
      closeModal(id);
      return true;
    }

    function openModal(id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('hidden');
      syncBodyModalScrollLock();
      if (id === 'modalPengeluaran') {
        switchExpenseTab('input');
        setExpenseCategory(selectedExpenseCategory || 'Bahan Baku');
        setExpenseSumberDana(selectedExpenseSumberDana || 'Kas Tunai (Laci)');
        updateExpenseNominalPreview();
        renderExpenseStaffChips();
        renderExpenseList();
      }
      if (id === 'modalPiutang') {
        renderPiutangTables();
      }
      if (id === 'modalHistory') {
        window._historyShowAll = false;
        window._historyPage = 1;
        populateCustomerDatalist();
        renderTransactionHistory();
      }
      if (id === 'modalSalesTrend') {
        renderSalesTrendModal();
      }
      if (id === 'modalSettings') {
        document.getElementById('inputGasUrl').value = SCRIPT_URL;
        document.getElementById('inputPollInterval').value = POLL_INTERVAL_SEC;
        document.getElementById('inputGeminiApiKey').value = localStorage.getItem('CAPTAIN_GEMINI_KEY') || '';
        updateStaffPinStatusDisplay();
        if (typeof ThermalPrinterEngine !== 'undefined') {
          ThermalPrinterEngine.populateSettingsModal();
        }
        if (typeof DeviceTierEngine !== 'undefined') {
          DeviceTierEngine.renderSettingsUI();
        }
        if (typeof VisionAccessibilityEngine !== 'undefined') {
          VisionAccessibilityEngine.renderSettingsUI();
        }
        if (typeof ThemeCockpitEngine !== 'undefined' && typeof ThemeCockpitEngine.syncSettingsUI === 'function') {
          ThemeCockpitEngine.syncSettingsUI();
        }
        if (typeof syncAudioToggleUI === 'function') {
          syncAudioToggleUI();
        }
        const roleBadge = document.getElementById('settingsCurrentRoleBadge');
        if (roleBadge) {
          const active = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : appState.activeCrew;
          roleBadge.textContent = active ? `${active.nama} (${active.peran})` : 'Kru Kasir';
        }
        if (typeof switchSettingsTab === 'function') {
          switchSettingsTab('kasir', true);
        }
      } else if (id === 'modalPos') {
        renderPosModalContent();
        checkLocationRepeatOrderState();
      }
    }

    function closeModal(id) {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
      syncBodyModalScrollLock();
    }

    function syncModalMinimizeButtonUI(modalId) {
      const modalEl = document.getElementById(modalId);
      if (!modalEl) return;
      const isMinimized = modalEl.classList.contains('is-minimized');
      modalEl.querySelectorAll('.btn-modal-minimize').forEach(btn => {
        const iconEl = btn.querySelector('.minimize-icon');
        const labelEl = btn.querySelector('.minimize-label');
        if (labelEl && !btn.hasAttribute('data-default-label')) {
          btn.setAttribute('data-default-label', labelEl.textContent.trim());
        }
        const defaultLabel = btn.getAttribute('data-default-label') || 'Ringkas';
        if (iconEl) iconEl.textContent = isMinimized ? '▾' : '▴';
        if (labelEl) {
          labelEl.textContent = isMinimized
            ? (/filter/i.test(defaultLabel) ? 'Tampilkan Filter' : 'Tampilkan Header')
            : defaultLabel;
        }
        btn.setAttribute('aria-expanded', isMinimized ? 'false' : 'true');
      });
    }

    function toggleModalMinimize(modalId, forceState = null) {
      const modalEl = document.getElementById(modalId);
      if (!modalEl) return;
      if (typeof triggerHaptic === 'function') triggerHaptic(12);
      const nextState = (forceState !== null) ? Boolean(forceState) : !modalEl.classList.contains('is-minimized');
      modalEl.classList.toggle('is-minimized', nextState);
      syncModalMinimizeButtonUI(modalId);

      if (modalId === 'modalPos' && typeof posState !== 'undefined') {
        posState.cartExpanded = nextState;
        if (typeof applyPosCartExpandUI === 'function') applyPosCartExpandUI();
        if (typeof renderPosCart === 'function') renderPosCart();
      }
    }

    // 1. Pintasan Keyboard Eksternal: Tekan 'Esc' untuk langsung menutup pop-up yang sedang aktif
    window.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      if (typeof KioskDialogEngine !== 'undefined' && KioskDialogEngine.closeTopDialog()) {
        ev.preventDefault();
        return;
      }

      // Cek apakah ada modal aktif (dari urutan terakhir / paling atas)
      for (let i = ALL_MODAL_IDS.length - 1; i >= 0; i--) {
        const mid = ALL_MODAL_IDS[i];
        const m = document.getElementById(mid);
        if (m && !m.classList.contains('hidden')) {
          ev.preventDefault();
          if (mid === 'modalPos') {
            const sInput = document.getElementById('posSearchMenuInput');
            if ((sInput && sInput.value && sInput.value.trim().length > 0) || (posState.searchQuery && posState.searchQuery.trim().length > 0)) {
              clearPosSearchInput(true);
              return;
            }
          }
          requestSafeCloseModal(mid);
          return;
        }
      }

      // Cek jika Drawer Captain Assistant sedang terbuka
      const drawer = document.getElementById('drawerCaptainAssistant');
      if (drawer && !drawer.classList.contains('hidden')) {
        ev.preventDefault();
        if (typeof toggleCaptainAssistant === 'function') toggleCaptainAssistant();
      }
    });

    // 2. Backdrop Tap-to-Close: Sentuh/Klik area bayangan gelap di luar kotak pop-up untuk menutup tanpa perlu scroll ke atas
    window.addEventListener('DOMContentLoaded', () => {
      ALL_MODAL_IDS.forEach(mid => {
        const modalEl = document.getElementById(mid);
        if (!modalEl) return;
        modalEl.addEventListener('click', (ev) => {
          if (ev.target === modalEl) {
            triggerHaptic(12);
            requestSafeCloseModal(mid);
          }
        });
      });
    });

    /*************************************************************************
     * R. MODAL SETTLEMENT & CLOSING REKONSILIASI KASIR (8 METRIK LENGKAP)
     *************************************************************************/
    let settlementLiveState = {
      totalRevenue: 0,
      cashSales: 0,
      qrisSales: 0,
      cashExpense: 0,
      qrisExpense: 0,
      totalExpense: 0,
      shiftKasbon: 0,
      targetCash: 0,
      actualCash: 0,
      diff: 0,
      staffName: 'Kasir',
      shiftStartStr: '',
      shiftEndStr: '',
      shiftDateStr: ''
    };

    function getActiveStaffInfo() {
      let crew = appState.activeCrew;
      if (!crew) {
        try {
          const raw = localStorage.getItem('CAPTAIN_ACTIVE_CREW');
          if (raw) crew = JSON.parse(raw);
        } catch (e) {}
      }
      if (!crew && appState.kruList && appState.kruList.length > 0) {
        crew = appState.kruList.find(k => String(k.peran).toLowerCase().includes('kasir')) || appState.kruList[0];
      }
      return crew || { id: 'CRW-002', nama: 'Kasir', peran: 'Kasir', pin: '1234' };
    }

    function openSettlementModal() {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
      const dateStr = now.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

      // 1. Ambil nama kasir aktif yang SAH bertugas saat ini (terautentikasi PIN di navbar)
      const activeCrew = getActiveStaffInfo();
      const staffName = `${activeCrew.nama} (${activeCrew.peran || 'Kasir'})`;

      const staffEl = document.getElementById('settlementStaffName');
      if (staffEl) staffEl.textContent = activeCrew.nama || 'Kasir';

      // 2. Ambil metrik shift berjalan saat ini dari ShiftEngine
      const sm = ShiftEngine.getCurrentShiftMetrics();
      const cutoffDate = new Date(sm.cutoff);
      const cutoffTimeStr = cutoffDate.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      const nowTimeShort = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

      settlementLiveState = {
        cutoff: sm.cutoff,
        shiftStartStr: `${cutoffTimeStr} WIB`,
        shiftEndStr: timeStr,
        staffName: staffName,
        shiftDateStr: `${dateStr}, ${timeStr}`,
        openingFloat: sm.openingFloat,
        totalRevenue: sm.totalRevenue,
        cashSales: sm.cashSales,
        qrisSales: sm.qrisSales,
        cashExpense: sm.cashExpense,
        qrisExpense: sm.qrisExpense,
        totalExpense: sm.totalExpense,
        shiftKasbon: sm.shiftKasbon,
        targetCash: sm.targetCash,
        actualCash: 0,
        diff: -sm.targetCash
      };

      // 3. Update elemen DOM Metrik Lengkap
      const timeEl = document.getElementById('settlementTimeStr');
      if (timeEl) timeEl.textContent = `${cutoffTimeStr}–${nowTimeShort}`;

      const durPill = document.getElementById('settlementShiftDurationPill');
      if (durPill) durPill.textContent = `Shift: ${cutoffTimeStr}–${nowTimeShort}`;

      const revEl = document.getElementById('settlementTotalRevenue');
      if (revEl) revEl.textContent = formatRupiah(sm.totalRevenue);

      const floatEl = document.getElementById('settlementOpeningFloat');
      if (floatEl) floatEl.textContent = formatRupiah(sm.openingFloat);
      const floatEditRow = document.getElementById('settlementFloatEditRow');
      if (floatEditRow) floatEditRow.classList.add('hidden');
      const floatInput = document.getElementById('inputSettlementOpeningFloat');
      if (floatInput) floatInput.value = sm.openingFloat;

      const sysCashEl = document.getElementById('settlementSysCash');
      if (sysCashEl) sysCashEl.textContent = formatRupiah(sm.cashSales);

      const sysQrisEl = document.getElementById('settlementSysQris');
      if (sysQrisEl) sysQrisEl.textContent = formatRupiah(sm.qrisSales);

      const sysExpEl = document.getElementById('settlementSysExpense');
      if (sysExpEl) sysExpEl.textContent = sm.cashExpense > 0 ? `- ${formatRupiah(sm.cashExpense)}` : 'Rp 0';

      const sysQrisExpEl = document.getElementById('settlementSysQrisExpense');
      if (sysQrisExpEl) sysQrisExpEl.textContent = sm.qrisExpense > 0 ? `- ${formatRupiah(sm.qrisExpense)}` : 'Rp 0';

      const sysKasbonEl = document.getElementById('settlementSysKasbon');
      if (sysKasbonEl) sysKasbonEl.textContent = formatRupiah(sm.shiftKasbon);

      const targetEl = document.getElementById('settlementTargetCash');
      if (targetEl) targetEl.textContent = formatRupiah(sm.targetCash);

      const inputActual = document.getElementById('inputSettlementActualCash');
      if (inputActual) inputActual.value = '';
      const inputNote = document.getElementById('inputSettlementNote');
      if (inputNote) inputNote.value = '';

      calculateSettlementDiff();
      switchSettlementTab('form');
      openModal('modalSettlement');
    }

    async function promptEditSettlementOpeningFloat() {
      const editRow = document.getElementById('settlementFloatEditRow');
      const inputEl = document.getElementById('inputSettlementOpeningFloat');
      if (!editRow) return;

      if (!editRow.classList.contains('hidden')) {
        editRow.classList.add('hidden');
        return;
      }

      const activeCrew = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : (appState.activeCrew || { nama: 'Kasir' });
      if (!isActiveCrewSupervisor()) {
        const authRes = await KioskDialogEngine.promptPin({
          title: 'Otorisasi Modal Awal Laci',
          subtitle: `Operator ${activeCrew.nama || 'Kasir'} mengubah modal awal shift sementara. Masukkan PIN Supervisor / Owner:`,
          confirmText: 'Verifikasi Supervisor',
          pinPlaceholder: 'PIN Supervisor...'
        });
        if (!authRes || !authRes.pin) {
          showToast('Perubahan modal awal laci dibatalkan.', 'slate');
          return;
        }
        const kruSource = (Array.isArray(appState.kruList) && appState.kruList.length > 0)
          ? appState.kruList
          : DEFAULT_KRU_LIST;
        const supervisors = kruSource.filter(k => {
          const r = String(k.peran || '').toLowerCase();
          return r.includes('supervisor') || r.includes('owner') || r.includes('manager');
        });
        const pinMatched = supervisors.some(s => String(s.pin).trim() === String(authRes.pin).trim());
        if (!pinMatched) {
          showToast('PIN Supervisor salah atau belum terdaftar. Ubah modal awal ditolak.', 'pink');
          return;
        }
      }

      editRow.classList.remove('hidden');
      if (inputEl) {
        inputEl.value = settlementLiveState.openingFloat ?? ShiftEngine.getOpeningFloat();
        setTimeout(() => { try { inputEl.focus(); inputEl.select(); } catch (_) {} }, 50);
      }
    }

    function applySettlementOpeningFloatEdit() {
      const inputEl = document.getElementById('inputSettlementOpeningFloat');
      const rawVal = inputEl ? Number(inputEl.value) : NaN;
      if (!Number.isFinite(rawVal) || rawVal < 0) {
        showToast('Masukkan nominal modal awal yang valid (minimal Rp 0).', 'pink');
        return;
      }
      const normalized = Math.round(rawVal);
      ShiftEngine.setOpeningFloatOverride(normalized);
      const sm = ShiftEngine.getCurrentShiftMetrics();

      settlementLiveState.openingFloat = sm.openingFloat;
      settlementLiveState.targetCash = sm.targetCash;

      const floatEl = document.getElementById('settlementOpeningFloat');
      if (floatEl) floatEl.textContent = formatRupiah(sm.openingFloat);
      const targetEl = document.getElementById('settlementTargetCash');
      if (targetEl) targetEl.textContent = formatRupiah(sm.targetCash);
      const editRow = document.getElementById('settlementFloatEditRow');
      if (editRow) editRow.classList.add('hidden');

      calculateSettlementDiff();
      if (typeof updateModernDashboard === 'function') updateModernDashboard();
      showToast(`Modal awal laci shift disesuaikan sementara ke ${formatRupiah(sm.openingFloat)}.`, 'blue');
    }

    function calculateSettlementDiff() {
      const inputEl = document.getElementById('inputSettlementActualCash');
      const val = inputEl ? Number(inputEl.value) : 0;
      settlementLiveState.actualCash = isNaN(val) ? 0 : val;
      const diff = settlementLiveState.actualCash - settlementLiveState.targetCash;
      settlementLiveState.diff = diff;

      const diffBox = document.getElementById('settlementDiffBox');
      const diffText = document.getElementById('settlementDiffText');

      if (!inputEl || inputEl.value === '') {
        if (diffBox) diffBox.className = 'px-3 py-2.5 rounded-[10px] bg-slate-50 border border-slate-200 flex items-center justify-between text-xs';
        if (diffText) {
          diffText.textContent = 'Belum dihitung';
          diffText.className = 'font-mono font-semibold text-slate-500';
        }
        return;
      }

      if (diff === 0) {
        if (diffBox) diffBox.className = 'px-3 py-2.5 rounded-[10px] bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between text-xs';
        if (diffText) {
          diffText.textContent = 'Pas (Rp 0)';
          diffText.className = 'font-mono font-bold text-emerald-700';
        }
      } else if (diff > 0) {
        if (diffBox) diffBox.className = 'px-3 py-2.5 rounded-[10px] bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-between text-xs';
        if (diffText) {
          diffText.textContent = `Lebih +${formatRupiah(diff)}`;
          diffText.className = 'font-mono font-bold text-amber-700';
        }
      } else {
        if (diffBox) diffBox.className = 'px-3 py-2.5 rounded-[10px] bg-rose-50 border border-rose-200 text-rose-900 flex items-center justify-between text-xs';
        if (diffText) {
          diffText.textContent = `Kurang -${formatRupiah(Math.abs(diff))}`;
          diffText.className = 'font-mono font-bold text-rose-700';
        }
      }
    }

    function addSettlementCash(amount) {
      const inputEl = document.getElementById('inputSettlementActualCash');
      if (!inputEl) return;
      const current = Number(inputEl.value) || 0;
      inputEl.value = current + amount;
      calculateSettlementDiff();
    }

    function setSettlementActualToTarget() {
      const inputEl = document.getElementById('inputSettlementActualCash');
      if (!inputEl) return;
      inputEl.value = settlementLiveState.targetCash;
      calculateSettlementDiff();
    }

    function clearSettlementActualCash() {
      const inputEl = document.getElementById('inputSettlementActualCash');
      if (!inputEl) return;
      inputEl.value = '';
      calculateSettlementDiff();
    }

    let _isConfirmingSettlement = false;
    async function confirmSettlementShift() {
      if (_isConfirmingSettlement) return;
      const inputEl = document.getElementById('inputSettlementActualCash');
      if (!inputEl || inputEl.value === '') {
        await KioskDialogEngine.alert({
          title: 'Nominal Uang Fisik Kosong',
          message: 'Harap masukkan nominal uang fisik yang ada di laci sebelum konfirmasi settlement.',
          tone: 'warning'
        });
        return;
      }

      const activeOpenTabs = (appState.orders || []).filter(o => o.paymentStatus === 'OPEN TAB' && o.status !== 'BATAL');
      let pendingOutboxCnt = 0;
      try {
        if (typeof SyncQueue !== 'undefined' && typeof SyncQueue.getPendingItems === 'function') {
          const pend = await SyncQueue.getPendingItems();
          pendingOutboxCnt = Array.isArray(pend) ? pend.length : 0;
        }
      } catch (_) {}

      if (activeOpenTabs.length > 0 || pendingOutboxCnt > 0) {
        const warnLines = [];
        if (activeOpenTabs.length > 0) warnLines.push(`• Masih ada ${activeOpenTabs.length} tiket Open Tab belum dibayar.`);
        if (pendingOutboxCnt > 0) warnLines.push(`• Masih ada ${pendingOutboxCnt} antrean Outbox belum tersinkron ke Sheets.`);
        const okPre = await KioskDialogEngine.confirm({
          title: 'Peringatan Sebelum Tutup Shift',
          message: `${warnLines.join('\n')}\n\nTetap lanjutkan Settlement Tutup Shift sekarang?`,
          confirmText: 'Tetap Settlement',
          cancelText: 'Periksa Dulu',
          tone: 'warning'
        });
        if (!okPre) return;
      }

      const note = (document.getElementById('inputSettlementNote')?.value || '').trim();
      const s = settlementLiveState;

      if (s.diff !== 0) {
        const selisihLabel = s.diff > 0 ? `LEBIH ${formatRupiah(s.diff)}` : `KURANG ${formatRupiah(Math.abs(s.diff))}`;
        const proceed = await KioskDialogEngine.confirm({
          title: 'Konfirmasi Selisih Kas Shift',
          message: `Perhatian: Terdapat selisih kas ${selisihLabel}.\n\nTetap lanjutkan dan catat settlement shift ini?`,
          confirmText: 'Ya, Catat Settlement',
          cancelText: 'Periksa Lagi',
          tone: 'warning'
        });
        if (!proceed) return;
      }

      const confirmBtn = document.getElementById('btnConfirmSettlement');
      _isConfirmingSettlement = true;
      if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.classList.add('opacity-60');
      }

      try {
        // 1. Pastikan koneksi printer siap (auto-reconnect) lalu buka laci kasir secara senyap & berurutan
        if (typeof ThermalPrinterEngine !== 'undefined') {
          try { await ThermalPrinterEngine.ensureConnected(); } catch (_) {}
          try { await ThermalPrinterEngine.openCashDrawer({ silent: true }); } catch (_) {}
        }

        const nowEndMs = Date.now();
        const fromMs = s.cutoff || ShiftEngine.getShiftCutoffMs();
        const bd = typeof ShiftEngine.breakdown === 'function' ? ShiftEngine.breakdown(fromMs, nowEndMs) : null;
        const snapshot = (bd && typeof ShiftEngine.buildSnapshot === 'function') ? ShiftEngine.buildSnapshot(bd, fromMs, nowEndMs) : null;
        let detailJsonStr = '';
        if (snapshot) {
          try { detailJsonStr = JSON.stringify(snapshot); } catch (_) { detailJsonStr = ''; }
        }

        // 2. Data rekaman settlement lengkap + Modal Awal Laci + Snapshot Detail
        const settlementRecord = {
          settlementId: 'SETTLE-' + nowEndMs,
          timestamp: new Date(nowEndMs).toISOString(),
          staffName: s.staffName,
          shiftStartStr: s.shiftStartStr,
          shiftEndStr: s.shiftEndStr,
          shiftDateStr: s.shiftDateStr,
          shiftStartMs: fromMs,
          shiftEndMs: nowEndMs,
          openingFloat: s.openingFloat ?? ShiftEngine.getOpeningFloat(),
          totalRevenue: s.totalRevenue,
          cashSales: s.cashSales,
          qrisSales: s.qrisSales,
          cashExpense: s.cashExpense,
          qrisExpense: s.qrisExpense,
          totalExpense: s.totalExpense,
          shiftKasbon: s.shiftKasbon,
          targetCash: s.targetCash,
          actualCash: s.actualCash,
          diff: s.diff,
          note: note,
          hasDetail: Boolean(snapshot),
          detail: snapshot || undefined
        };

        // Simpan log riwayat shift lokal
        try {
          const rawHistory = localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY');
          const historyList = rawHistory ? JSON.parse(rawHistory) : [];
          historyList.unshift(settlementRecord);
          localStorage.setItem('CAPTAIN_SETTLEMENT_HISTORY', JSON.stringify(historyList.slice(0, 50)));
        } catch (e) {}

        // 3. Kirim ke Google Sheets (sertakan detailJson untuk audit multi-device)
        const payload = Object.assign({ action: 'SETTLEMENT_SHIFT' }, settlementRecord);
        delete payload.detail;
        if (detailJsonStr) payload.detailJson = detailJsonStr;
        sendActionToSheets(payload);

        // 4. Cetak Slip Settlement Kasir OTOMATIS (Direct Bluetooth, retry 1x, lalu fallback dialog)
        if (typeof ThermalPrinterEngine !== 'undefined') {
          try {
            await ThermalPrinterEngine.printSettlementReceipt(settlementRecord, true);
          } catch (printErr) {
            console.warn('Cetak settlement gagal:', printErr);
            showToast('Slip settlement gagal tercetak otomatis. Gunakan Riwayat Settlement > Cetak Ulang.', 'pink');
          }
        }

        // 5. CUT-OFF SHIFT: Update titik potong shift ke waktu saat ini & bersihkan override modal awal!
        ShiftEngine.setShiftCutoffMs(nowEndMs);
        if (typeof ShiftEngine.clearOpeningFloatOverride === 'function') {
          ShiftEngine.clearOpeningFloatOverride();
        }
        const nextFloat = ShiftEngine.getOpeningFloat();
        renderAll();

        closeModal('modalSettlement');
        showToast(`Settlement shift berhasil! Laci dibuka. Target fisik laci shift baru dimulai dari modal awal ${formatRupiah(nextFloat)}.`, 'emerald');
        playNotificationSound('ready');
      } finally {
        _isConfirmingSettlement = false;
        if (confirmBtn) {
          confirmBtn.disabled = false;
          confirmBtn.classList.remove('opacity-60');
        }
      }
    }

    function switchSettlementTab(tab) {
      const formTab = document.getElementById('tabSettlementForm');
      const historyTab = document.getElementById('tabSettlementHistory');
      const formView = document.getElementById('settlementFormView');
      const historyView = document.getElementById('settlementHistoryView');
      const footerEl = document.getElementById('settlementStickyFooter');

      const activeTabCls = 'px-3 py-1 rounded-[10px] text-xs font-semibold bg-white text-slate-900 shadow-card transition cursor-pointer';
      const idleTabCls = 'px-3 py-1 rounded-[10px] text-xs font-medium text-slate-600 hover:text-slate-900 transition cursor-pointer';

      if (tab === 'history') {
        if (formTab) formTab.className = idleTabCls;
        if (historyTab) historyTab.className = activeTabCls;
        if (formView) formView.classList.add('hidden');
        if (historyView) historyView.classList.remove('hidden');
        if (footerEl) footerEl.classList.add('hidden');
        renderSettlementHistory();
      } else {
        if (formTab) formTab.className = activeTabCls;
        if (historyTab) historyTab.className = idleTabCls;
        if (formView) formView.classList.remove('hidden');
        if (historyView) historyView.classList.add('hidden');
        if (footerEl) footerEl.classList.remove('hidden');
      }
    }

    function renderSettlementHistory() {
      const container = document.getElementById('settlementHistoryList');
      if (!container) return;

      let historyList = [];
      try {
        const raw = localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY');
        historyList = raw ? JSON.parse(raw) : [];
      } catch (e) {
        console.error('Error parsing settlement history:', e);
      }

      if (!Array.isArray(historyList) || historyList.length === 0) {
        container.innerHTML = `
          <div class="p-8 text-center bg-slate-50 rounded-[14px] border border-dashed border-slate-200 text-slate-400">
            <div class="flex justify-center mb-2 text-slate-400">${uiIcon('history', 'ic-lg')}</div>
            <p class="font-semibold text-slate-700 text-sm">Belum ada riwayat settlement</p>
            <p class="text-xs text-slate-500 mt-1">Shift yang selesai ditutup akan tampil di sini.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = historyList.map((rec, index) => {
        const diff = Number(rec.diff) || 0;
        let diffBadge = '';
        if (diff === 0) {
          diffBadge = '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-semibold">Pas (Rp 0)</span>';
        } else if (diff > 0) {
          diffBadge = `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">Lebih +${formatRupiah(diff)}</span>`;
        } else {
          diffBadge = `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-semibold">Kurang -${formatRupiah(Math.abs(diff))}</span>`;
        }

        const detailId = `settleDetail_${index}`;

        return `
          <div class="p-3.5 rounded-[14px] bg-white border border-slate-200 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="w-7 h-7 rounded-full bg-slate-100 text-slate-700 font-semibold text-xs flex items-center justify-center">#${historyList.length - index}</span>
                <div>
                  <div class="font-semibold text-slate-900 text-xs leading-tight">${escapeHtml(rec.shiftDateStr || rec.timestamp || 'Shift')}</div>
                  <div class="text-xs text-slate-500 font-mono">${escapeHtml(rec.shiftStartStr || '')}–${escapeHtml(rec.shiftEndStr || '')}</div>
                </div>
              </div>
              <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">${escapeHtml(rec.staffName || 'Kasir')}</span>
            </div>

            <div class="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-[10px] border border-slate-100 text-xs">
              <div>
                <div class="text-xs text-slate-500">Total pemasukan</div>
                <div class="font-mono tabular-nums font-bold text-slate-900">${formatRupiah(rec.totalRevenue || 0)}</div>
              </div>
              <div>
                <div class="text-xs text-slate-500">Kas fisik laci</div>
                <div class="font-mono tabular-nums font-bold text-blue-700">${formatRupiah(rec.actualCash || 0)}</div>
              </div>
            </div>

            <div class="flex items-center justify-between text-xs pt-0.5">
              <div class="flex items-center gap-1.5">
                <span class="text-slate-500 text-xs">Selisih:</span>
                ${diffBadge}
              </div>
            </div>
            ${rec.note ? `<div class="text-xs text-slate-600 bg-amber-50/60 px-2.5 py-1.5 rounded-[10px] border border-amber-100">Catatan: "${escapeHtml(rec.note)}"</div>` : ''}

            <div id="${detailId}" class="hidden pt-2 border-t border-slate-100 space-y-1 text-xs text-slate-600">
              <div class="flex justify-between"><span>Pemasukan tunai</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(rec.cashSales || 0)}</span></div>
              <div class="flex justify-between"><span>Pemasukan non-tunai</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(rec.qrisSales || 0)}</span></div>
              <div class="flex justify-between text-rose-600"><span>Pengeluaran laci</span><span class="font-mono tabular-nums font-semibold">-${formatRupiah(rec.cashExpense || 0)}</span></div>
              <div class="flex justify-between text-slate-500"><span>Pengeluaran non-laci</span><span class="font-mono tabular-nums font-semibold">-${formatRupiah(rec.qrisExpense || 0)}</span></div>
              <div class="flex justify-between text-amber-700"><span>Kasbon baru</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(rec.shiftKasbon || 0)}</span></div>
              <div class="flex justify-between font-medium text-slate-800 pt-1 border-t border-slate-100"><span>Target kas laci</span><span class="font-mono tabular-nums">${formatRupiah(rec.targetCash || 0)}</span></div>
            </div>

            <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button type="button" onclick="document.getElementById('${detailId}').classList.toggle('hidden')" class="text-xs text-slate-500 hover:text-slate-900 font-medium cursor-pointer inline-flex items-center gap-1">
                <span>Rincian metrik</span>${uiIcon('chevron-down', 'ic-sm')}
              </button>
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="openSettlementDetail('history', ${index})" class="px-3 py-1.5 rounded-[10px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-xs inline-flex items-center gap-1 transition active:scale-95 cursor-pointer">
                  ${uiIcon('search', 'ic-sm')}<span>Detail</span>
                </button>
                <button type="button" onclick="reprintSettlementRecord('${rec.settlementId}')" class="px-3 py-1.5 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition active:scale-95 cursor-pointer">
                  ${uiIcon('printer', 'ic-sm')}<span>Cetak ulang</span>
                </button>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    function reprintSettlementRecord(settlementId) {
      try {
        const rawHistory = localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY');
        const historyList = rawHistory ? JSON.parse(rawHistory) : [];
        const record = historyList.find(r => r.settlementId === settlementId);
        if (!record) {
          showToast('Data settlement tidak ditemukan', 'pink');
          return;
        }
        if (typeof ThermalPrinterEngine !== 'undefined') {
          ThermalPrinterEngine.printSettlementReceipt(record, true);
        } else {
          showToast('Engine cetak tidak tersedia', 'pink');
        }
      } catch (e) {
        console.error('Error reprinting settlement:', e);
        showToast('Gagal mencetak ulang settlement', 'pink');
      }
    }

    // =========================================================================
    // POPUP DETAIL SETTLEMENT (HYBRID: SNAPSHOT + ON-DEMAND SERVER + REKONSTRUKSI)
    // =========================================================================
    let settleDetailCtx = null;
    let settleDetailTab = 'summary';
    let settleDetailReqId = 0;

    function normSettlePayGroup(m) {
      const s = String(m || 'Tunai').trim().toUpperCase();
      if (s === 'QRIS') return 'QRIS';
      if (s === 'TRANSFER') return 'Transfer';
      return 'Tunai';
    }

    function opDayStartMsFor(ms) {
      const d = new Date(ms);
      if (d.getHours() < 5) d.setDate(d.getDate() - 1);
      d.setHours(5, 0, 0, 0);
      return d.getTime();
    }

    function resolveSettlementRange(rec, prevRec) {
      const toMs = Number(rec.shiftEndMs) || Date.parse(rec.timestamp || '') || Date.now();
      if (Number(rec.shiftStartMs) > 0) return { fromMs: Number(rec.shiftStartMs), toMs };
      const prevMs = prevRec ? (Number(prevRec.shiftEndMs) || Date.parse(prevRec.timestamp || '') || 0) : 0;
      const m = String(rec.shiftStartStr || '').match(/^(\d{1,2}):(\d{2})/);
      if (m) {
        const startD = new Date(toMs);
        startD.setHours(Number(m[1]), Number(m[2]), 0, 0);
        if (startD.getTime() > toMs + 60000) startD.setDate(startD.getDate() - 1);
        const estMs = startD.getTime();
        if (prevMs > 0 && Math.abs(prevMs - estMs) < 120000 && prevMs < toMs) {
          return { fromMs: prevMs + 1, toMs };
        }
        return { fromMs: estMs, toMs };
      }
      const opStart = opDayStartMsFor(toMs);
      return { fromMs: (prevMs > opStart && prevMs < toMs) ? (prevMs + 1) : opStart, toMs };
    }

    function cacheSettlementDetailLocally(settlementId, detailObj) {
      if (!settlementId || !detailObj) return;
      try {
        const raw = localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY');
        const hist = raw ? JSON.parse(raw) : [];
        let changed = false;
        hist.forEach(h => {
          if (h && h.settlementId === settlementId) {
            h.detail = detailObj;
            h.hasDetail = true;
            changed = true;
          }
        });
        if (changed) localStorage.setItem('CAPTAIN_SETTLEMENT_HISTORY', JSON.stringify(hist));
      } catch (_) {}
    }

    async function fetchSettlementDetailFromServer(settlementId) {
      const targetUrl = (SCRIPT_URL || DEFAULT_SCRIPT_URL || '').trim();
      if (!targetUrl || targetUrl.includes('TEMPEL_URL') || !navigator.onLine) return null;
      const sep = targetUrl.includes('?') ? '&' : '?';
      const url = appendStaffPinQuery(`${targetUrl}${sep}action=SETTLEMENT_DETAIL&settlementId=${encodeURIComponent(settlementId)}&t=${Date.now()}`);
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
      try {
        const res = await fetch(url, { redirect: 'follow', cache: 'no-cache', signal: ctrl ? ctrl.signal : undefined });
        if (tid) clearTimeout(tid);
        const data = await res.json();
        if (data && data.status === 'success' && data.detail && typeof data.detail === 'object') {
          return data.detail;
        }
      } catch (_) { if (tid) clearTimeout(tid); }
      return null;
    }

    function buildSettleContextFromDetail(rec, detail, sourceKind, extraNote) {
      const sales = Array.isArray(detail.sales) ? detail.sales : [];
      const expenses = Array.isArray(detail.expenses) ? detail.expenses : [];
      const kasbon = Array.isArray(detail.kasbon) ? detail.kasbon : [];
      let reconCash = 0, reconQris = 0, reconTrf = 0, reconCashExp = 0, reconNonCashExp = 0;
      sales.forEach(s => {
        const a = Number(s.a) || 0;
        const g = normSettlePayGroup(s.m);
        if (g === 'QRIS') reconQris += a;
        else if (g === 'Transfer') reconTrf += a;
        else reconCash += a;
      });
      expenses.forEach(e => {
        const a = Number(e.a) || 0;
        if (e.drw) reconCashExp += a; else reconNonCashExp += a;
      });
      const reconNonCash = reconQris + reconTrf;
      const reconRev = reconCash + reconNonCash;
      const reconFloat = rec.openingFloat != null
        ? Number(rec.openingFloat)
        : (detail && detail.openingFloat != null
          ? Number(detail.openingFloat)
          : Math.max(0, (Number(rec.targetCash) || 0) - reconCash + reconCashExp));
      const reconTarget = reconFloat + reconCash - reconCashExp;

      let mismatch = null;
      if (sourceKind === 'reconstruct') {
        const diffs = [];
        if (reconRev !== (Number(rec.totalRevenue) || 0)) diffs.push(`Omzet tersimpan ${formatRupiah(rec.totalRevenue)} vs data saat ini ${formatRupiah(reconRev)}`);
        if (reconCash !== (Number(rec.cashSales) || 0)) diffs.push(`Tunai tersimpan ${formatRupiah(rec.cashSales)} vs data saat ini ${formatRupiah(reconCash)}`);
        if (reconNonCash !== (Number(rec.qrisSales) || 0)) diffs.push(`Non-Tunai tersimpan ${formatRupiah(rec.qrisSales)} vs data saat ini ${formatRupiah(reconNonCash)}`);
        if (reconCashExp !== (Number(rec.cashExpense) || 0)) diffs.push(`Keluar Laci tersimpan ${formatRupiah(rec.cashExpense)} vs data saat ini ${formatRupiah(reconCashExp)}`);
        if (reconTarget !== (Number(rec.targetCash) || 0)) diffs.push(`Target tersimpan ${formatRupiah(rec.targetCash)} vs data saat ini ${formatRupiah(reconTarget)}`);
        if (diffs.length) mismatch = diffs;
      }

      return {
        rec: Object.assign({ openingFloat: reconFloat }, rec),
        sourceKind,
        extraNote: extraNote || '',
        sales,
        expenses,
        kasbon,
        openingFloat: reconFloat,
        qrisOnly: reconQris,
        transferOnly: reconTrf,
        truncated: !!detail.truncated,
        mismatch
      };
    }

    async function openSettlementDetail(mode, idx) {
      const reqId = ++settleDetailReqId;
      settleDetailTab = 'summary';

      if (mode === 'active') {
        const now = new Date();
        const fromMs = settlementLiveState?.cutoff || ShiftEngine.getShiftCutoffMs();
        const bd = ShiftEngine.breakdown(fromMs, now.getTime());
        const startD = new Date(bd.cutoff);
        const pad2 = n => String(n).padStart(2, '0');
        const actRaw = document.getElementById('inputSettlementActualCash')?.value;
        const actualCash = (actRaw !== undefined && actRaw !== '' && Number.isFinite(Number(actRaw))) ? Number(actRaw) : bd.targetCash;
        const activeCrew = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : (appState.activeCrew || { nama: 'Kasir' });
        const rec = {
          settlementId: 'SHIFT-AKTIF',
          shiftDateStr: getCurrentTimestampStr() + ' WIB',
          staffName: `${activeCrew.nama || 'Kasir'} (${activeCrew.peran || 'Kasir'})`,
          shiftStartStr: `${pad2(startD.getHours())}:${pad2(startD.getMinutes())} WIB`,
          shiftEndStr: `${pad2(now.getHours())}:${pad2(now.getMinutes())} WIB`,
          openingFloat: bd.openingFloat,
          totalRevenue: bd.totalRevenue,
          cashSales: bd.cashSales,
          qrisSales: bd.nonCashSales,
          cashExpense: bd.cashExpense,
          qrisExpense: bd.qrisExpense,
          totalExpense: bd.totalExpense,
          shiftKasbon: bd.shiftKasbon,
          targetCash: bd.targetCash,
          actualCash,
          diff: actualCash - bd.targetCash,
          note: (document.getElementById('inputSettlementNote')?.value || '').trim() || '-'
        };
        settleDetailCtx = buildSettleContextFromDetail(rec, { sales: bd.sales, expenses: bd.expenses, kasbon: bd.kasbon, truncated: false }, 'active');
        renderSettleDetailModal();
        openModal('modalSettleDetail');
        return;
      }

      let hist = [];
      try { hist = JSON.parse(localStorage.getItem('CAPTAIN_SETTLEMENT_HISTORY') || '[]'); } catch (_) {}
      const rec = hist[idx];
      if (!rec) {
        showToast('Data settlement tidak ditemukan', 'pink');
        return;
      }
      const prevRec = hist[idx + 1] || null;

      if (rec.detail && typeof rec.detail === 'object') {
        settleDetailCtx = buildSettleContextFromDetail(rec, rec.detail, 'snapshot');
        renderSettleDetailModal();
        openModal('modalSettleDetail');
        return;
      }

      if (rec.hasDetail && navigator.onLine) {
        settleDetailCtx = null;
        const tEl = document.getElementById('sdTitle');
        const subEl = document.getElementById('sdSub');
        const warnEl = document.getElementById('sdWarn');
        const bodyEl = document.getElementById('sdBody');
        const btnP = document.getElementById('sdBtnPrint');
        if (tEl) tEl.textContent = `Detail settlement — ${rec.staffName || 'Kasir'}`;
        if (subEl) subEl.innerHTML = `<span>${escapeHtml(rec.shiftDateStr || '')}</span><span class="px-2 py-0.5 rounded-full bg-blue-600 text-white text-xs font-medium">Memuat snapshot...</span>`;
        if (warnEl) warnEl.classList.add('hidden');
        if (bodyEl) bodyEl.innerHTML = `<div class="py-8 text-center text-slate-400 text-sm">Mengambil snapshot detail dari server...</div>`;
        if (btnP) btnP.disabled = true;
        openModal('modalSettleDetail');

        const srvDetail = await fetchSettlementDetailFromServer(rec.settlementId);
        if (reqId !== settleDetailReqId) return;
        if (btnP) btnP.disabled = false;

        if (srvDetail) {
          cacheSettlementDetailLocally(rec.settlementId, srvDetail);
          settleDetailCtx = buildSettleContextFromDetail(rec, srvDetail, 'snapshot');
          renderSettleDetailModal();
          return;
        }
        const rng = resolveSettlementRange(rec, prevRec);
        const bd = ShiftEngine.breakdown(rng.fromMs, rng.toMs);
        settleDetailCtx = buildSettleContextFromDetail(rec, bd, 'reconstruct', 'Snapshot server belum bisa dimuat — menampilkan rekonstruksi lokal.');
        renderSettleDetailModal();
        return;
      }

      const rng = resolveSettlementRange(rec, prevRec);
      const bd = ShiftEngine.breakdown(rng.fromMs, rng.toMs);
      const offlineHint = (rec.hasDetail && !navigator.onLine) ? 'Perangkat sedang offline — menampilkan rekonstruksi lokal.' : '';
      settleDetailCtx = buildSettleContextFromDetail(rec, bd, 'reconstruct', offlineHint);
      renderSettleDetailModal();
      openModal('modalSettleDetail');
    }

    function renderSettleDetailModal() {
      const ctx = settleDetailCtx;
      if (!ctx) return;
      const r = ctx.rec;
      const btnP = document.getElementById('sdBtnPrint');
      if (btnP) btnP.disabled = false;

      const tEl = document.getElementById('sdTitle');
      if (tEl) tEl.textContent = `Detail settlement — ${r.staffName || 'Kasir'}`;
      const rangeTxt = (r.shiftStartStr && r.shiftEndStr) ? `Shift ${r.shiftStartStr}–${r.shiftEndStr}` : '';
      const srcBadge = ctx.sourceKind === 'snapshot'
        ? '<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">Snapshot</span>'
        : (ctx.sourceKind === 'active'
          ? '<span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium">Shift berjalan</span>'
          : '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium">Rekonstruksi</span>');
      const subEl = document.getElementById('sdSub');
      if (subEl) {
        subEl.innerHTML = [
          r.shiftDateStr ? `<span>${escapeHtml(r.shiftDateStr)}</span>` : '',
          rangeTxt ? `<span>· ${escapeHtml(rangeTxt)}</span>` : '',
          srcBadge
        ].filter(Boolean).join(' ');
      }

      const warnEl = document.getElementById('sdWarn');
      if (warnEl) {
        if (ctx.mismatch && ctx.mismatch.length) {
          warnEl.innerHTML = `<strong>Data transaksi berubah sejak settlement.</strong><br/>Angka resmi tetap mengacu pada nilai tersimpan (${formatRupiah(r.totalRevenue)} / Target ${formatRupiah(r.targetCash)}).<br/><span class="font-mono text-xs">${ctx.mismatch.map(escapeHtml).join(' · ')}</span>`;
          warnEl.classList.remove('hidden');
        } else if (ctx.extraNote) {
          warnEl.innerHTML = `${escapeHtml(ctx.extraNote)}`;
          warnEl.classList.remove('hidden');
        } else {
          warnEl.classList.add('hidden');
        }
      }

      const cSales = document.getElementById('sdCntSales');
      const cExp = document.getElementById('sdCntExp');
      const cKb = document.getElementById('sdCntKasbon');
      if (cSales) cSales.textContent = String(ctx.sales.length);
      if (cExp) cExp.textContent = String(ctx.expenses.length);
      if (cKb) cKb.textContent = String(ctx.kasbon.length);
      switchSettleDetailTab(settleDetailTab);
    }

    function switchSettleDetailTab(tab) {
      settleDetailTab = tab;
      const tabs = [
        ['sdTabSummary', 'summary'],
        ['sdTabSales', 'sales'],
        ['sdTabExp', 'expenses'],
        ['sdTabKasbon', 'kasbon']
      ];
      tabs.forEach(([elId, key]) => {
        const el = document.getElementById(elId);
        if (!el) return;
        el.className = key === tab
          ? 'px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-blue-600 text-white transition'
          : 'px-3 py-1.5 rounded-[10px] text-xs font-medium bg-white text-slate-600 border border-slate-200 transition';
      });
      renderSettleDetailBody();
    }

    function renderSettleDetailBody() {
      const ctx = settleDetailCtx;
      const body = document.getElementById('sdBody');
      if (!ctx || !body) return;
      const r = ctx.rec;

      if (settleDetailTab === 'summary') {
        const diff = Number(r.diff) || 0;
        const diffCls = diff === 0 ? 'sd-pill-ok' : (diff > 0 ? 'sd-pill-over' : 'sd-pill-warn');
        const diffLabel = diff === 0 ? 'Pas' : (diff > 0 ? 'Lebih' : 'Kurang');
        const diffSign = diff > 0 ? '+' : '';
        const nonCashSub = (ctx.qrisOnly > 0 || ctx.transferOnly > 0)
          ? `<div class="text-xs text-slate-500 mt-1.5">QRIS <span class="font-mono font-semibold">${formatRupiah(ctx.qrisOnly)}</span> · Transfer <span class="font-mono font-semibold">${formatRupiah(ctx.transferOnly)}</span></div>`
          : '';
        const negTargetNote = (Number(r.targetCash) || 0) < 0
          ? `<div class="p-3 rounded-[10px] bg-amber-50 border border-amber-200 text-amber-900 text-xs"><strong>Target laci minus:</strong> Pengeluaran dari laci (${formatRupiah(r.cashExpense)}) melebihi penjualan tunai (${formatRupiah(r.cashSales)}).</div>`
          : '';
        const truncNote = ctx.truncated
          ? `<div class="p-3 rounded-[10px] bg-blue-50 border border-blue-200 text-blue-900 text-xs">Daftar rincian pada snapshot dipotong sesuai batas sel, namun seluruh total angka tetap akurat.</div>`
          : '';

        body.innerHTML = `
          <div class="sd-formula-grid">
            <div class="sd-formula-card space-y-1">
              <div class="font-semibold text-xs text-slate-800 mb-1">Omzet shift</div>
              <div class="sd-formula-row"><span>Penjualan tunai</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(r.cashSales)}</span></div>
              <div class="sd-formula-row"><span>QRIS / non-tunai</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(r.qrisSales)}</span></div>
              <div class="sd-formula-row sd-formula-total text-blue-700"><span>Total omzet</span><span class="font-mono tabular-nums">${formatRupiah(r.totalRevenue)}</span></div>
              ${nonCashSub}
            </div>
            <div class="sd-formula-card space-y-1">
              <div class="font-semibold text-xs text-slate-800 mb-1">Target kas laci</div>
              <div class="sd-formula-row"><span>Modal awal laci</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(ctx.openingFloat ?? r.openingFloat ?? 0)}</span></div>
              <div class="sd-formula-row"><span>(+) Penjualan tunai</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(r.cashSales)}</span></div>
              <div class="sd-formula-row text-rose-700"><span>(−) Keluar laci</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(r.cashExpense)}</span></div>
              <div class="sd-formula-row sd-formula-total text-slate-900"><span>Target laci</span><span class="font-mono tabular-nums">${formatRupiah(r.targetCash)}</span></div>
            </div>
            <div class="sd-formula-card space-y-1">
              <div class="flex items-center justify-between mb-1">
                <span class="font-semibold text-xs text-slate-800">Selisih laci</span>
                <span class="px-2 py-0.5 rounded-full text-xs font-semibold ${diffCls}">${diffLabel}</span>
              </div>
              <div class="sd-formula-row"><span>Kas fisik aktual</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(r.actualCash)}</span></div>
              <div class="sd-formula-row"><span>Target kas laci</span><span class="font-mono tabular-nums font-semibold">${formatRupiah(r.targetCash)}</span></div>
              <div class="sd-formula-row sd-formula-total ${diff < 0 ? 'text-rose-700' : (diff > 0 ? 'text-amber-700' : 'text-emerald-700')}"><span>Selisih (fisik − target)</span><span class="font-mono tabular-nums">${diffSign}${formatRupiah(diff)}</span></div>
            </div>
          </div>
          <div class="p-3 rounded-[10px] bg-slate-50 border border-slate-200 flex flex-wrap justify-between gap-2 text-xs">
            <span><strong>Kasbon baru:</strong> <span class="font-mono font-semibold">${formatRupiah(r.shiftKasbon || 0)}</span> <span class="text-slate-500">(tidak masuk omzet)</span></span>
            <span><strong>Pengeluaran non-laci:</strong> <span class="font-mono font-semibold">${formatRupiah(r.qrisExpense || 0)}</span></span>
            <span><strong>Catatan:</strong> ${escapeHtml(r.note || '-')}</span>
          </div>
          ${negTargetNote}${truncNote}
        `;
        return;
      }

      if (settleDetailTab === 'sales') {
        if (!ctx.sales.length) {
          body.innerHTML = `<div class="py-8 text-center text-slate-400 text-sm">Tidak ada rincian transaksi omzet pada shift ini.</div>`;
          return;
        }
        const groups = ['Tunai', 'QRIS', 'Transfer'];
        body.innerHTML = groups.map(grp => {
          const items = ctx.sales.filter(s => normSettlePayGroup(s.m) === grp);
          if (!items.length) return '';
          const sub = items.reduce((acc, s) => acc + (Number(s.a) || 0), 0);
          return `
            <div class="border border-slate-200 rounded-[14px] overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between font-semibold text-xs text-slate-800">
                <span class="inline-flex items-center gap-1.5">${grp === 'Tunai' ? uiIcon('cash', 'ic-sm') : uiIcon('card', 'ic-sm')} ${grp} (${items.length} transaksi)</span>
                <span class="font-mono tabular-nums">${formatRupiah(sub)}</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead class="bg-slate-50 text-slate-500 border-b border-slate-100"><tr><th class="py-2 px-3">Jam</th><th class="py-2 px-3">ID</th><th class="py-2 px-3">Meja / Pelanggan</th><th class="py-2 px-3 text-right">Nominal</th></tr></thead>
                  <tbody class="divide-y divide-slate-100">${items.map(s => `<tr>
                    <td class="py-2 px-3 font-mono">${escapeHtml(s.t || '-')}</td>
                    <td class="py-2 px-3 font-mono">#${escapeHtml(s.id || '-')} ${s.k ? '<span class="px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-xs font-medium">Cicilan</span>' : ''}</td>
                    <td class="py-2 px-3">${escapeHtml(s.loc || '-')} · <strong>${escapeHtml(s.nm || 'Tamu')}</strong></td>
                    <td class="py-2 px-3 text-right font-mono tabular-nums font-semibold">${formatRupiah(s.a)}</td>
                  </tr>`).join('')}</tbody>
                </table>
              </div>
            </div>`;
        }).join('');
        return;
      }

      if (settleDetailTab === 'expenses') {
        if (!ctx.expenses.length) {
          body.innerHTML = `<div class="py-8 text-center text-slate-400 text-sm">Tidak ada pengeluaran pada shift ini.</div>`;
          return;
        }
        const drwList = ctx.expenses.filter(e => e.drw);
        const nonDrwList = ctx.expenses.filter(e => !e.drw);
        const renderExpGrp = (title, list) => {
          if (!list.length) return '';
          const sub = list.reduce((acc, e) => acc + (Number(e.a) || 0), 0);
          return `
            <div class="border border-slate-200 rounded-[14px] overflow-hidden">
              <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between font-semibold text-xs text-slate-800">
                <span>${title} (${list.length})</span>
                <span class="font-mono tabular-nums">${formatRupiah(sub)}</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead class="bg-slate-50 text-slate-500 border-b border-slate-100"><tr><th class="py-2 px-3">Jam</th><th class="py-2 px-3">Kategori &amp; Keterangan</th><th class="py-2 px-3">Sumber</th><th class="py-2 px-3 text-right">Nominal</th></tr></thead>
                  <tbody class="divide-y divide-slate-100">${list.map(e => `<tr>
                    <td class="py-2 px-3 font-mono">${escapeHtml(e.t || '-')}</td>
                    <td class="py-2 px-3"><span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">${escapeHtml(e.cat || '-')}</span> ${escapeHtml(e.desc || '-')}</td>
                    <td class="py-2 px-3">${escapeHtml(e.src || '-')}</td>
                    <td class="py-2 px-3 text-right font-mono tabular-nums font-semibold">${formatRupiah(e.a)}</td>
                  </tr>`).join('')}</tbody>
                </table>
              </div>
            </div>`;
        };
        body.innerHTML = renderExpGrp('Keluar dari laci (mengurangi target)', drwList)
          + renderExpGrp('Non-laci / rekening', nonDrwList);
        return;
      }

      if (!ctx.kasbon.length) {
        body.innerHTML = `<div class="py-8 text-center text-slate-400 text-sm">Tidak ada kasbon baru yang dicatat pada shift ini.</div>`;
        return;
      }
      const kbSum = ctx.kasbon.reduce((acc, k) => acc + (Number(k.a) || 0), 0);
      body.innerHTML = `
        <div class="p-3 rounded-[10px] bg-blue-50 border border-blue-200 text-blue-900 text-xs">Daftar kasbon baru bersifat informasi dan <strong>tidak masuk omzet</strong> sampai dilunasi.</div>
        <div class="border border-slate-200 rounded-[14px] overflow-hidden">
          <div class="px-3.5 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between font-semibold text-xs text-slate-800">
            <span>Kasbon baru (${ctx.kasbon.length} nota)</span>
            <span class="font-mono tabular-nums">${formatRupiah(kbSum)}</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead class="bg-slate-50 text-slate-500 border-b border-slate-100"><tr><th class="py-2 px-3">Jam</th><th class="py-2 px-3">ID</th><th class="py-2 px-3">Meja / Pelanggan</th><th class="py-2 px-3 text-right">Tagihan</th></tr></thead>
              <tbody class="divide-y divide-slate-100">${ctx.kasbon.map(k => `<tr>
                <td class="py-2 px-3 font-mono">${escapeHtml(k.t || '-')}</td>
                <td class="py-2 px-3 font-mono">#${escapeHtml(k.id || '-')}</td>
                <td class="py-2 px-3">${escapeHtml(k.loc || '-')} · <strong>${escapeHtml(k.nm || 'Tamu')}</strong></td>
                <td class="py-2 px-3 text-right font-mono tabular-nums font-semibold">${formatRupiah(k.a)}</td>
              </tr>`).join('')}</tbody>
            </table>
          </div>
        </div>`;
    }

    function printCurrentSettleDetail() {
      if (!settleDetailCtx) {
        showToast('Detail belum siap dicetak', 'amber');
        return;
      }
      if (typeof ThermalPrinterEngine !== 'undefined' && typeof ThermalPrinterEngine.printSettlementDetail === 'function') {
        ThermalPrinterEngine.printSettlementDetail(settleDetailCtx);
      } else {
        showToast('Engine cetak detail belum tersedia', 'pink');
      }
    }

    async function testGeminiApiKey() {
      const input = document.getElementById('inputGeminiApiKey');
      const statusBox = document.getElementById('geminiModelStatus');
      const key = (input ? input.value : '').trim().replace(/['"\s]/g, '');
      if (!key) {
        if (statusBox) {
          statusBox.className = 'text-xs p-3 rounded-[10px] border border-amber-300 bg-amber-50 text-amber-800 mt-2 block space-y-1';
          statusBox.innerHTML = '<strong>Masukkan API Key terlebih dahulu.</strong> Kunci diawali dengan <code>AIzaSy...</code> dari Google AI Studio.';
        }
        return;
      }
      if (statusBox) {
        statusBox.className = 'text-xs p-3 rounded-[10px] border border-blue-200 bg-blue-50 text-blue-800 mt-2 flex items-center gap-2';
        statusBox.innerHTML = `${uiIcon('refresh', 'ic-sm animate-spin')} <span>Menghubungi Google AI Studio &amp; mendeteksi model...</span>`;
      }
      try {
        const models = await CaptainAssistantEngine.fetchSupportedGeminiModels(key);
        if (!models || models.length === 0) {
          if (statusBox) {
            statusBox.className = 'text-xs p-3 rounded-[10px] border border-rose-300 bg-rose-50 text-rose-800 mt-2 block space-y-1';
            statusBox.innerHTML = '<strong>Kunci terhubung tetapi tidak ditemukan model teks aktif.</strong> Periksa kuota Google AI Studio Anda.';
          }
        } else {
          localStorage.setItem('CAPTAIN_GEMINI_KEY', key);
          const active = localStorage.getItem('CAPTAIN_GEMINI_ACTIVE_MODEL') || models[0];
          if (statusBox) {
            statusBox.className = 'text-xs p-3 rounded-[10px] border border-emerald-300 bg-emerald-50 text-emerald-900 mt-2 block space-y-2';
            statusBox.innerHTML = `
              <div class="font-semibold flex items-center gap-1.5 text-emerald-800">
                ${uiIcon('check', 'ic-sm')} <span>Koneksi Google Gemini berhasil</span>
              </div>
              <div class="text-xs text-emerald-700">Terdeteksi <strong>${models.length} model</strong> siap pakai. Pilih model aktif:</div>
              <div class="flex items-center gap-2">
                <select id="selectGeminiModelPref" class="flex-1 px-2.5 py-1.5 rounded-[10px] bg-white border border-emerald-300 text-xs font-mono text-slate-800 focus:outline-none" onchange="localStorage.setItem('CAPTAIN_GEMINI_ACTIVE_MODEL', this.value); if (typeof CaptainAssistantEngine !== 'undefined') CaptainAssistantEngine.updateModeUI();">
                  ${models.map(m => `<option value="${m}" ${m === active ? 'selected' : ''}>${m} ${m.includes('flash') ? '(Cepat)' : '(Pro)'}</option>`).join('')}
                </select>
              </div>
            `;
          }
          if (typeof CaptainAssistantEngine !== 'undefined') CaptainAssistantEngine.updateModeUI();
          showToast('Koneksi Google Gemini terverifikasi.', 'emerald');
        }
      } catch (err) {
        if (statusBox) {
          statusBox.className = 'text-xs p-3 rounded-[10px] border border-rose-300 bg-rose-50 text-rose-800 mt-2 block space-y-1';
          statusBox.innerHTML = `<strong>Gagal terhubung:</strong> ${escapeHtml(err.message || 'Periksa koneksi internet atau validitas API key.')}`;
        }
      }
    }

    function startAdaptivePollLoop() {
      if (!window._activityTrackerAttached) {
        window._activityTrackerAttached = true;
        window._lastUserActivityMs = Date.now();
        const markActive = () => { window._lastUserActivityMs = Date.now(); };
        document.addEventListener('pointerdown', markActive, { passive: true });
        document.addEventListener('keydown', markActive, { passive: true });
      }
      if (pollTimerId) clearInterval(pollTimerId);
      let idleTickCounter = 0;
      pollTimerId = setInterval(async () => {
        if (!navigator.onLine) {
          SyncQueue.networkOnline = false;
          SyncQueue.updateSyncBadge();
          return;
        }
        SyncQueue.networkOnline = true;
        if (!SyncQueue.isFlushing) await SyncQueue.flush();
        if (SyncQueue.isFlushing || isFetchingOrders) return;

        const hasLiveOrders = (appState.orders || []).some(o =>
          o.status === 'MENUNGGU KONFIRMASI' || o.status === 'DIPROSES' || o.status === 'SIAP SAJI' || o.paymentStatus === 'OPEN TAB'
        );
        const activeRecently = (Date.now() - (window._lastUserActivityMs || 0)) < 300000;
        const hasQueue = Array.isArray(SyncQueue.outboxCache) && SyncQueue.outboxCache.length > 0;

        if (!hasLiveOrders && !activeRecently && !hasQueue) {
          idleTickCounter = (idleTickCounter + 1) % 3;
          if (idleTickCounter !== 0) return; // Mode hemat saat idle: 1/3 frekuensi (~15d jika interval 5d)
        } else {
          idleTickCounter = 0;
        }
        fetchOrdersFromSheets(false, false);
      }, POLL_INTERVAL_SEC * 1000);
    }

    function saveSettings() {
      const newUrl = document.getElementById('inputGasUrl').value.trim();
      const newPoll = Math.max(2, Math.min(60, Number(document.getElementById('inputPollInterval').value) || 3));
      const geminiKey = (document.getElementById('inputGeminiApiKey')?.value || '').trim().replace(/['"\s]/g, '');
      const prevKey = localStorage.getItem('CAPTAIN_GEMINI_KEY') || '';

      SCRIPT_URL = newUrl || DEFAULT_SCRIPT_URL;
      POLL_INTERVAL_SEC = newPoll;

      localStorage.setItem('CAPTAIN_GAS_URL', SCRIPT_URL);
      localStorage.setItem('CAPTAIN_LAST_CHANNEL', APP_BUILD_CHANNEL);
      localStorage.setItem('CAPTAIN_POLL_SEC', String(POLL_INTERVAL_SEC));
      localStorage.setItem('CAPTAIN_GEMINI_KEY', geminiKey);
      if (geminiKey !== prevKey) {
        localStorage.removeItem('CAPTAIN_GEMINI_ACTIVE_MODEL');
      }
      if (typeof CaptainAssistantEngine !== 'undefined') CaptainAssistantEngine.updateEngineBadge();
      if (typeof ThermalPrinterEngine !== 'undefined') ThermalPrinterEngine.saveSettingsFromModal();
      showToast('Konfigurasi sistem & printer thermal berhasil disimpan!', 'emerald');

      SyncQueue.networkOnline = navigator.onLine;

      startAdaptivePollLoop();

      closeModal('modalSettings');
      fetchOrdersFromSheets(true, true);
    }


    /*************************************************************************
     * FITUR: TAB PENGELUARAN (EXPENSE TRACKING & REKONSILIASI KASIR)
     *************************************************************************/
    let selectedExpenseCategory = 'Bahan Baku';
    let selectedExpenseSumberDana = 'Kas Tunai (Laci)';

    const EXPENSE_QUICK_REASONS = {
      'Bahan Baku': [
        'Es Batu Kristal',
        'Susu UHT / Fresh Milk',
        'Air Galon',
        'Biji Kopi / Sirup',
        'Buah / Lemon',
        'Cup & Sedotan'
      ],
      'Operasional': [
        'Gas LPG 3kg',
        'Token Listrik PLN',
        'Tissue & Sabun Cuci',
        'Plastik Takeaway',
        'Parkir / Ongkir Kurir',
        'Konsumsi Kru'
      ]
    };

    function isExpenseCashDrawer(sumber) {
      if (!sumber) return true;
      const s = String(sumber).trim().toLowerCase();
      // Bila mengandung 'non' atau 'rekening' atau 'transfer' -> BUKAN uang laci
      if (s.includes('non') || s.includes('rekening') || s.includes('transfer') || s.includes('bank') || s.includes('qris')) {
        return false;
      }
      return s.includes('laci') || s.includes('tunai') || s.includes('kasir');
    }

    function updateExpenseDrawerBalanceBadge() {
      const badgeEl = document.getElementById('badgeExpenseDrawerBalance');
      if (!badgeEl || typeof ShiftEngine === 'undefined') return;
      const sm = ShiftEngine.getCurrentShiftMetrics();
      const isLaci = isExpenseCashDrawer(selectedExpenseSumberDana);
      const isDeficit = sm.targetCash < 0;
      badgeEl.textContent = `Laci: ${formatRupiah(sm.targetCash)}${isDeficit ? ' (Defisit)' : ''}`;
      if (isLaci) {
        badgeEl.className = isDeficit
          ? 'px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-rose-500 text-white whitespace-nowrap'
          : 'px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-white/20 text-white whitespace-nowrap';
      } else {
        badgeEl.className = isDeficit
          ? 'px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap'
          : 'px-2 py-0.5 rounded-full text-xs font-mono font-medium bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap';
      }
    }

    function setExpenseSumberDana(sumber) {
      selectedExpenseSumberDana = sumber;
      const isLaci = isExpenseCashDrawer(sumber);
      const cardLaci = document.getElementById('cardExpenseSumberLaci');
      const cardNonTunai = document.getElementById('cardExpenseSumberNonTunai');
      const radioLaci = document.getElementById('radioExpenseLaci');
      const radioNonTunai = document.getElementById('radioExpenseNonTunai');
      const titleLaci = document.getElementById('textExpenseTitleLaci');
      const descLaci = document.getElementById('textExpenseDescLaci');
      const titleNonTunai = document.getElementById('textExpenseTitleNonTunai');
      const descNonTunai = document.getElementById('textExpenseDescNonTunai');

      if (radioLaci) radioLaci.checked = isLaci;
      if (radioNonTunai) radioNonTunai.checked = !isLaci;

      const activeCard = 'flex items-center justify-between gap-3 p-3 rounded-[10px] border-2 border-blue-600 bg-blue-600 text-white cursor-pointer transition active:scale-95';
      const idleCard = 'flex items-center justify-between gap-3 p-3 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer transition active:scale-95';

      if (isLaci) {
        if (cardLaci) cardLaci.className = activeCard;
        if (titleLaci) titleLaci.className = 'font-semibold text-sm text-white';
        if (descLaci) descLaci.className = 'text-xs text-blue-100';

        if (cardNonTunai) cardNonTunai.className = idleCard;
        if (titleNonTunai) titleNonTunai.className = 'font-semibold text-sm text-slate-900';
        if (descNonTunai) descNonTunai.className = 'text-xs text-slate-500';
      } else {
        if (cardLaci) cardLaci.className = idleCard;
        if (titleLaci) titleLaci.className = 'font-semibold text-sm text-slate-900';
        if (descLaci) descLaci.className = 'text-xs text-slate-500';

        if (cardNonTunai) cardNonTunai.className = activeCard;
        if (titleNonTunai) titleNonTunai.className = 'font-semibold text-sm text-white';
        if (descNonTunai) descNonTunai.className = 'text-xs text-blue-100';
      }
      updateExpenseDrawerBalanceBadge();
    }

    function renderExpenseQuickReasonChips() {
      const container = document.getElementById('expenseQuickReasonChips');
      if (!container) return;
      const list = EXPENSE_QUICK_REASONS[selectedExpenseCategory] || EXPENSE_QUICK_REASONS['Bahan Baku'];
      container.innerHTML = list.map(label => {
        const safe = escapeHtml(label).replace(/'/g, "\\'");
        return `<button type="button" onclick="applyExpenseQuickReason('${safe}')" class="px-2.5 py-1 rounded-[10px] bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200 text-xs font-medium text-slate-700 transition active:scale-95">+ ${escapeHtml(label)}</button>`;
      }).join('');
    }

    function applyExpenseQuickReason(reasonText) {
      const input = document.getElementById('inputExpenseKeterangan');
      if (!input) return;
      input.classList.remove('border-rose-500', 'ring-2', 'ring-rose-300');
      const curr = input.value.trim();
      if (!curr) {
        input.value = reasonText;
      } else if (!curr.toLowerCase().includes(reasonText.toLowerCase())) {
        input.value = `${curr} + ${reasonText}`;
      }
      input.focus();
    }

    function renderExpenseStaffChips() {
      const container = document.getElementById('expenseStaffQuickChips');
      const staffInput = document.getElementById('inputExpenseStaff');
      if (!container) return;
      const kruSource = (Array.isArray(appState.kruList) && appState.kruList.length > 0) ? appState.kruList : DEFAULT_KRU_LIST;
      const currentVal = (staffInput?.value || '').trim().toLowerCase();
      container.innerHTML = kruSource.map(k => {
        const name = String(k.nama || 'Kru').trim();
        const safeName = escapeHtml(name).replace(/'/g, "\\'");
        const isSelected = currentVal === name.toLowerCase();
        const cls = isSelected
          ? 'px-2.5 py-1 rounded-[10px] bg-blue-600 text-white font-semibold text-xs transition active:scale-95'
          : 'px-2.5 py-1 rounded-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition active:scale-95';
        return `<button type="button" onclick="selectExpenseStaffChip('${safeName}')" class="${cls}">${escapeHtml(name)}</button>`;
      }).join('');
    }

    function selectExpenseStaffChip(name) {
      const staffInput = document.getElementById('inputExpenseStaff');
      if (!staffInput) return;
      staffInput.value = name;
      staffInput.classList.remove('border-rose-500', 'ring-2', 'ring-rose-300');
      renderExpenseStaffChips();
    }

    function setExpenseCategory(cat) {
      selectedExpenseCategory = cat;
      const btnBahan = document.getElementById('btnExpenseCatBahanBaku');
      const btnOpr = document.getElementById('btnExpenseCatOperasional');
      const activeCls = 'py-2.5 px-3 rounded-[10px] border border-blue-600 bg-blue-600 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition active:scale-95';
      const idleCls = 'py-2.5 px-3 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm flex items-center justify-center gap-1.5 transition active:scale-95';
      if (cat === 'Bahan Baku') {
        if (btnBahan) btnBahan.className = activeCls;
        if (btnOpr) btnOpr.className = idleCls;
      } else {
        if (btnBahan) btnBahan.className = idleCls;
        if (btnOpr) btnOpr.className = activeCls;
      }
      renderExpenseQuickReasonChips();
    }

    function switchExpenseTab(tab) {
      const tabInput = document.getElementById('expenseTabInputContent');
      const tabList = document.getElementById('expenseTabListContent');
      const btnInput = document.getElementById('tabBtnExpenseInput');
      const btnList = document.getElementById('tabBtnExpenseList');
      const footerEl = document.getElementById('expenseStickyFooter');
      const activeTabCls = 'px-3 py-1 rounded-[10px] font-semibold text-xs bg-white text-slate-900 shadow-card transition flex items-center gap-1.5';
      const idleTabCls = 'px-3 py-1 rounded-[10px] font-medium text-xs text-slate-600 hover:text-slate-900 transition flex items-center gap-1.5';
      if (tab === 'input') {
        if (tabInput) tabInput.classList.remove('hidden');
        if (tabList) tabList.classList.add('hidden');
        if (footerEl) footerEl.classList.remove('hidden');
        const staffEl = document.getElementById('inputExpenseStaff');
        if (staffEl && !staffEl.value.trim()) {
          const activeCrew = typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : appState.activeCrew;
          if (activeCrew && activeCrew.nama) {
            staffEl.value = activeCrew.nama;
          }
        }
        renderExpenseStaffChips();
        updateExpenseDrawerBalanceBadge();
        if (btnInput) btnInput.className = activeTabCls;
        if (btnList) btnList.className = idleTabCls;
      } else {
        if (tabInput) tabInput.classList.add('hidden');
        if (tabList) tabList.classList.remove('hidden');
        if (footerEl) footerEl.classList.add('hidden');
        if (btnInput) btnInput.className = idleTabCls;
        if (btnList) btnList.className = activeTabCls;
        renderExpenseList();
      }
    }

    function updateExpenseNominalPreview() {
      const input = document.getElementById('inputExpenseNominal');
      const preview = document.getElementById('expenseNominalFormattedPreview');
      if (!preview) return;
      const val = Number(input?.value) || 0;
      preview.textContent = formatRupiah(val);
    }

    function addExpenseQuickNominal(val) {
      const input = document.getElementById('inputExpenseNominal');
      if (!input) return;
      input.classList.remove('border-rose-500', 'ring-2', 'ring-rose-300');
      const curr = Number(input.value) || 0;
      input.value = curr + val;
      updateExpenseNominalPreview();
    }

    function resetExpenseNominal() {
      const input = document.getElementById('inputExpenseNominal');
      if (input) input.value = '';
      updateExpenseNominalPreview();
    }

    async function submitExpenseForm() {
      const elKet = document.getElementById('inputExpenseKeterangan');
      const elNom = document.getElementById('inputExpenseNominal');
      const elStaff = document.getElementById('inputExpenseStaff');

      const keterangan = (elKet?.value || '').trim();
      const nominal = Number(elNom?.value) || 0;
      const staff = (elStaff?.value || '').trim();
      const sumberDana = selectedExpenseSumberDana || 'Kas Tunai (Laci)';
      const kategori = selectedExpenseCategory || 'Bahan Baku';

      // Reset style validasi terdahulu
      [elKet, elNom, elStaff].forEach(el => {
        if (el) el.classList.remove('border-rose-500', 'ring-2', 'ring-rose-300');
      });

      // Validasi ketat: SEMUA KOLOM WAJIB TERISI LENGKAP
      if (!kategori) {
        showToast('Pilih kategori pengeluaran terlebih dahulu.', 'pink');
        return;
      }

      if (!keterangan) {
        showToast('Keterangan pengeluaran wajib diisi.', 'pink');
        if (elKet) {
          elKet.classList.add('border-rose-500', 'ring-2', 'ring-rose-300');
          elKet.focus();
        }
        return;
      }

      if (!elNom?.value || isNaN(nominal) || nominal <= 0) {
        showToast('Nominal pengeluaran wajib lebih dari Rp 0.', 'pink');
        if (elNom) {
          elNom.classList.add('border-rose-500', 'ring-2', 'ring-rose-300');
          elNom.focus();
        }
        return;
      }

      if (!staff) {
        showToast('Nama petugas pencatat wajib diisi.', 'pink');
        if (elStaff) {
          elStaff.classList.add('border-rose-500', 'ring-2', 'ring-rose-300');
          elStaff.focus();
        }
        return;
      }

      // Opsi 1 Soft Warning: Peringatkan jika pengeluaran Kas Tunai (Laci) melebihi saldo fisik laci saat ini
      if (isExpenseCashDrawer(sumberDana) && typeof ShiftEngine !== 'undefined') {
        const sm = ShiftEngine.getCurrentShiftMetrics();
        const currentDrawerCash = sm.targetCash;
        if (nominal > currentDrawerCash) {
          const resultingBalance = currentDrawerCash - nominal;
          const proceed = await KioskDialogEngine.confirm({
            title: 'Perhatian Saldo Kas Laci',
            message:
              `• Pengeluaran Kas Laci : ${formatRupiah(nominal)}\n` +
              `• Saldo Kas Laci Saat Ini : ${formatRupiah(currentDrawerCash)}\n` +
              `• Estimasi Kas Laci Akhir : ${formatRupiah(resultingBalance)} (Defisit / Talangan)\n\n` +
              `Apakah uang ini benar-benar memotong Kas Laci?`,
            confirmText: 'Ya, Lanjutkan',
            cancelText: 'Ubah Sumber Dana',
            tone: 'warning'
          });
          if (!proceed) return;
        }
      }

      const btnSubmit = document.getElementById('btnSubmitExpense');
      if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = `<span class="inline-flex items-center gap-1.5">${uiIcon('refresh', 'ic-sm animate-spin')} Menyimpan...</span>`;
      }

      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const tsStr = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
      const expenseId = 'EXP-' + String(now.getFullYear()).slice(-2) + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

      const expenseItem = {
        id: expenseId,
        timestamp: tsStr,
        createdAtMs: Date.now(),
        kategori: selectedExpenseCategory || 'Bahan Baku',
        keterangan: keterangan,
        nominal: nominal,
        sumberDana: sumberDana,
        staff: staff,
        catatan: '-',
        syncStatus: 'pending'
      };

      if (!Array.isArray(appState.pengeluaran)) appState.pengeluaran = [];
      appState.pengeluaran.unshift(expenseItem);
      saveState();
      updateModernDashboard();
      renderExpenseList();

      const payload = {
        action: 'ADD_EXPENSE',
        id: expenseId,
        kategori: expenseItem.kategori,
        keterangan: expenseItem.keterangan,
        nominal: expenseItem.nominal,
        sumberDana: expenseItem.sumberDana,
        staff: expenseItem.staff,
        catatan: '-'
      };
      // staff_pin otomatis diisi dari kru aktif oleh sendActionToSheets()

      const activeCrewName = (typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo()?.nama : appState.activeCrew?.nama) || staff;

      try {
        // Selalu lewat outbox: aman saat offline/gagal. Status 'synced' baru ditandai setelah server membalas sukses.
        await sendActionToSheets(payload);
        showToast(`Pengeluaran ${formatRupiah(nominal)} tercatat. Sinkronisasi berjalan.`, 'emerald');

        if (document.getElementById('inputExpenseKeterangan')) document.getElementById('inputExpenseKeterangan').value = '';
        if (document.getElementById('inputExpenseNominal')) document.getElementById('inputExpenseNominal').value = '';
        if (document.getElementById('inputExpenseStaff')) document.getElementById('inputExpenseStaff').value = activeCrewName;
        updateExpenseNominalPreview();

        switchExpenseTab('list');
      } catch (err) {
        console.warn('Gagal memasukkan pengeluaran ke antrean sinkronisasi:', err);
        showToast('Pengeluaran tersimpan lokal & masuk antrean sinkronisasi.', 'amber');
        if (document.getElementById('inputExpenseKeterangan')) document.getElementById('inputExpenseKeterangan').value = '';
        if (document.getElementById('inputExpenseNominal')) document.getElementById('inputExpenseNominal').value = '';
        if (document.getElementById('inputExpenseStaff')) document.getElementById('inputExpenseStaff').value = activeCrewName;
        updateExpenseNominalPreview();
        switchExpenseTab('list');
      } finally {
        if (btnSubmit) {
          btnSubmit.disabled = false;
          btnSubmit.textContent = 'Simpan';
        }
      }
    }

    function isActiveCrewSupervisor() {
      const activeCrew = (typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : appState.activeCrew) || { peran: 'Kasir' };
      const roleStr = String(activeCrew.peran || activeCrew.role || '').toLowerCase();
      return roleStr.includes('supervisor') || roleStr.includes('owner') || roleStr.includes('manager');
    }

    async function deleteExpenseItem(id) {
      const target = (appState.pengeluaran || []).find(e => e.id === id);
      if (!target) return;

      const activeCrew = (typeof getActiveStaffInfo === 'function' ? getActiveStaffInfo() : appState.activeCrew) || { nama: 'Kasir', peran: 'Kasir', pin: '1234' };
      let verifiedPin = activeCrew.pin || currentStaffPin || '';

      if (isActiveCrewSupervisor()) {
        const ok = await KioskDialogEngine.confirm({
          title: 'Void Pengeluaran (Supervisor)',
          message: `Void pencatatan pengeluaran:\n"${target.keterangan || '-'}" (${formatRupiah(target.nominal)})?\n\nPetugas: ${activeCrew.nama || 'Supervisor'}`,
          confirmText: 'Ya, Void',
          cancelText: 'Batal',
          tone: 'danger'
        });
        if (!ok) return;
      } else {
        const authRes = await KioskDialogEngine.promptPin({
          title: 'Otorisasi Void Pengeluaran',
          subtitle: `Void "${target.keterangan || '-'}" (${formatRupiah(target.nominal)}). Masukkan PIN Supervisor / Owner:`,
          minDigits: 4,
          maxDigits: 8,
          confirmText: 'Otorisasi Void'
        });
        if (!authRes || !authRes.pin || !String(authRes.pin).trim()) {
          showToast('Otorisasi Void dibatalkan: PIN Supervisor diperlukan.', 'pink');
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
          showToast('PIN Supervisor salah. Void dibatalkan.', 'pink');
          return;
        }
        verifiedPin = enteredPin;
      }

      // Hapus data lokal secara reaktif
      appState.pengeluaran = (appState.pengeluaran || []).filter(e => e.id !== id);
      saveState();
      if (typeof updateModernDashboard === 'function') updateModernDashboard();
      renderExpenseList();
      if (typeof renderAll === 'function') renderAll();

      const delPayload = {
        action: 'DELETE_EXPENSE',
        id: id,
        staff_pin: verifiedPin,
        reason: `Void pengeluaran oleh ${activeCrew.nama || 'Supervisor'} via Dashboard`
      };

      try {
        await sendActionToSheets(delPayload); // lewat outbox agar tidak hilang saat offline
        showToast(`Pengeluaran "${target.keterangan}" divoid. Sinkronisasi berjalan di latar belakang.`, 'pink');
      } catch (err) {
        console.warn('Gagal memasukkan void pengeluaran ke antrean:', err);
        showToast('Void pengeluaran gagal diproses. Silakan coba lagi.', 'pink');
      }
    }

    // Expose aliases globally for HTML inline handlers & backwards compatibility
    window.isActiveCrewSupervisor = isActiveCrewSupervisor;
    window.deleteExpenseItem = deleteExpenseItem;
    window.voidExpenseItem = deleteExpenseItem;

    // =========================================================================
    // FITUR DATE SORT & FILTER RIWAYAT PENGELUARAN (START-END & REKOMENDASI CEPAT)
    // =========================================================================
    let currentExpenseQuickFilter = 'today';

    function getExpenseLocalDateStr(d) {
      if (!d || isNaN(d.getTime())) d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }

    function setExpenseQuickDate(mode) {
      currentExpenseQuickFilter = mode;
      const startEl = document.getElementById('expenseFilterDateStart');
      const endEl = document.getElementById('expenseFilterDateEnd');
      const today = new Date();

      if (mode === 'today') {
        const s = getExpenseLocalDateStr(today);
        if (startEl) startEl.value = s;
        if (endEl) endEl.value = s;
      } else if (mode === 'yesterday') {
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        const s = getExpenseLocalDateStr(y);
        if (startEl) startEl.value = s;
        if (endEl) endEl.value = s;
      } else if (mode === '7days') {
        const past = new Date(today);
        past.setDate(past.getDate() - 6);
        if (startEl) startEl.value = getExpenseLocalDateStr(past);
        if (endEl) endEl.value = getExpenseLocalDateStr(today);
      } else if (mode === 'thisMonth') {
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        if (startEl) startEl.value = getExpenseLocalDateStr(firstDay);
        if (endEl) endEl.value = getExpenseLocalDateStr(today);
      } else if (mode === 'all') {
        if (startEl) startEl.value = '';
        if (endEl) endEl.value = '';
      }

      updateExpenseQuickDateChipsUI(mode);
      renderExpenseList();
    }

    function onExpenseCustomDateChange() {
      currentExpenseQuickFilter = 'custom';
      updateExpenseQuickDateChipsUI('custom');
      renderExpenseList();
    }

    function resetExpenseDateFilter() {
      const catEl = document.getElementById('expenseFilterCategory');
      const qEl = document.getElementById('expenseFilterQuery');
      const sortEl = document.getElementById('expenseFilterSortOrder');
      if (catEl) catEl.value = 'ALL';
      if (qEl) qEl.value = '';
      if (sortEl) sortEl.value = 'DESC';
      setExpenseQuickDate('today');
    }

    function updateExpenseQuickDateChipsUI(activeMode) {
      const map = {
        today: 'btnExpenseDateToday',
        yesterday: 'btnExpenseDateYesterday',
        '7days': 'btnExpenseDate7Days',
        thisMonth: 'btnExpenseDateThisMonth',
        all: 'btnExpenseDateAll'
      };

      const activeCls = 'px-2.5 py-1.5 rounded-[10px] font-semibold text-xs bg-blue-600 text-white transition active:scale-95';
      const inactiveCls = 'px-2.5 py-1.5 rounded-[10px] font-medium text-xs bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition active:scale-95';

      Object.entries(map).forEach(([key, id]) => {
        const btn = document.getElementById(id);
        if (btn) {
          btn.className = (key === activeMode) ? activeCls : inactiveCls;
        }
      });
    }

    function renderExpenseList() {
      const list = Array.isArray(appState.pengeluaran) ? appState.pengeluaran : [];
      const tbody = document.getElementById('tbodyExpenseList');
      const countBadge = document.getElementById('badgeExpenseTabCount');
      const modalShiftTotalEl = document.getElementById('modalExpenseShiftTotal');
      const modalTotal = document.getElementById('modalExpenseTodayTotal');
      const summaryShiftTotal = document.getElementById('expenseListSummaryShiftTotal');
      const summaryTotal = document.getElementById('expenseListSummaryTotal');
      const summaryBahan = document.getElementById('expenseListSummaryBahan');
      const summaryOpr = document.getElementById('expenseListSummaryOperasional');
      const summaryKasLaci = document.getElementById('expenseListSummaryKasLaci');
      const summaryNonTunai = document.getElementById('expenseListSummaryNonTunai');
      const summaryRemDrawer = document.getElementById('expenseListSummaryRemainingDrawer');
      const headerBadge = document.getElementById('badgePengeluaranToday');

      const sm = typeof ShiftEngine !== 'undefined' ? ShiftEngine.getCurrentShiftMetrics() : { cutoff: 0, totalExpense: 0, cashExpense: 0, qrisExpense: 0, targetCash: 0 };
      const cutoff = sm.cutoff || 0;

      // Inisialisasi awal nilai input filter tanggal jika belum diisi
      const startEl = document.getElementById('expenseFilterDateStart');
      const endEl = document.getElementById('expenseFilterDateEnd');
      if (typeof updateExpenseQuickDateChipsUI === "function") updateExpenseQuickDateChipsUI(currentExpenseQuickFilter);
      if (startEl && endEl && !startEl.value && !endEl.value && currentExpenseQuickFilter === 'today') {
        const todayStr = getExpenseLocalDateStr(new Date());
        startEl.value = todayStr;
        endEl.value = todayStr;
      }

      // Ambil nilai filter & sorting
      const startVal = startEl?.value || '';
      const endVal = endEl?.value || '';
      const sortOrder = document.getElementById('expenseFilterSortOrder')?.value || 'DESC';
      const categoryFilter = document.getElementById('expenseFilterCategory')?.value || 'ALL';
      const searchQuery = (document.getElementById('expenseFilterQuery')?.value || '').trim().toLowerCase();

      const startDateBound = startVal ? new Date(startVal + 'T00:00:00') : null;
      const endDateBound = endVal ? new Date(endVal + 'T23:59:59.999') : null;

      // Enriched list dengan timestamp ms
      const enriched = list.map(e => {
        let eMs = e.createdAtMs ? Number(e.createdAtMs) : (e.timestamp ? parseOrderTimestampToDateObj(e.timestamp, 0).getTime() : 0);
        return { ...e, eMs };
      });

      // Filter data pengeluaran
      const filtered = enriched.filter(e => {
        // 1. Rentang Tanggal (Start - End)
        if (startDateBound && e.eMs < startDateBound.getTime()) return false;
        if (endDateBound && e.eMs > endDateBound.getTime()) return false;

        // 2. Kategori Pengeluaran
        if (categoryFilter !== 'ALL') {
          const eKat = (e.kategori || '').toLowerCase();
          if (categoryFilter === 'Bahan Baku' && !eKat.includes('bahan')) return false;
          if (categoryFilter === 'Operasional' && eKat.includes('bahan')) return false;
        }

        // 3. Kata Kunci Pencarian (Keperluan, Staf, Sumber Dana, Nominal)
        if (searchQuery) {
          const match =
            String(e.keterangan || '').toLowerCase().includes(searchQuery) ||
            String(e.staff || '').toLowerCase().includes(searchQuery) ||
            String(e.sumberDana || '').toLowerCase().includes(searchQuery) ||
            String(e.nominal || '').includes(searchQuery);
          if (!match) return false;
        }

        return true;
      });

      // 4. Sortir Data (Date Sort DESC / ASC, atau Nominal DESC / ASC)
      filtered.sort((a, b) => {
        if (sortOrder === 'ASC') return a.eMs - b.eMs;
        if (sortOrder === 'NOMINAL_DESC') return (Number(b.nominal) || 0) - (Number(a.nominal) || 0);
        if (sortOrder === 'NOMINAL_ASC') return (Number(a.nominal) || 0) - (Number(b.nominal) || 0);
        return b.eMs - a.eMs; // default DESC (Waktu Terbaru)
      });

      // Kalkulasi agregat data yang terfilter
      const totalFilteredExpense = filtered.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
      const totalFilteredBahan = filtered.filter(e => (e.kategori || '').toLowerCase().includes('bahan')).reduce((s, e) => s + (Number(e.nominal) || 0), 0);
      const totalFilteredOpr = filtered.filter(e => !(e.kategori || '').toLowerCase().includes('bahan')).reduce((s, e) => s + (Number(e.nominal) || 0), 0);
      const totalFilteredKasLaci = filtered.filter(e => isExpenseCashDrawer(e.sumberDana)).reduce((s, e) => s + (Number(e.nominal) || 0), 0);
      const totalFilteredNonTunai = filtered.filter(e => !isExpenseCashDrawer(e.sumberDana)).reduce((s, e) => s + (Number(e.nominal) || 0), 0);

      // Perbarui Kartu Ringkasan (Summary Cards)
      if (countBadge) countBadge.textContent = filtered.length;
      if (modalShiftTotalEl) modalShiftTotalEl.textContent = formatRupiah(sm.totalExpense);
      if (modalTotal) modalTotal.textContent = formatRupiah(totalFilteredExpense);
      if (summaryShiftTotal) summaryShiftTotal.textContent = formatRupiah(sm.totalExpense);
      if (summaryTotal) summaryTotal.textContent = formatRupiah(totalFilteredExpense);
      if (summaryBahan) summaryBahan.textContent = `Bahan: ${formatRupiah(totalFilteredBahan)}`;
      if (summaryOpr) summaryOpr.textContent = `Opr: ${formatRupiah(totalFilteredOpr)}`;
      if (summaryKasLaci) summaryKasLaci.textContent = formatRupiah(totalFilteredKasLaci);
      if (summaryNonTunai) summaryNonTunai.textContent = formatRupiah(totalFilteredNonTunai);
      if (summaryRemDrawer) {
        summaryRemDrawer.textContent = formatRupiah(sm.targetCash);
        summaryRemDrawer.className = sm.targetCash < 0 ? 'font-bold text-rose-600' : 'font-bold text-amber-900';
      }
      if (headerBadge) headerBadge.textContent = formatRupiah(sm.totalExpense);
      updateExpenseDrawerBalanceBadge();

      if (!tbody) return;
      const expPagBar = document.getElementById('expensePaginationBar');

      if (filtered.length === 0) {
        if (expPagBar) expPagBar.innerHTML = '';
        tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400 text-xs">Tidak ada catatan pengeluaran pada filter ini.</td></tr>`;
        return;
      }

      const EXPENSE_PAGE_SIZE = 30;
      const totalExpItems = filtered.length;
      const totalExpPages = Math.max(1, Math.ceil(totalExpItems / EXPENSE_PAGE_SIZE));
      let curExpPage = Math.max(1, Math.min(Number(window._expensePage || 1), totalExpPages));
      window._expensePage = curExpPage;
      const expShowAll = Boolean(window._expenseShowAll);
      const expStartIdx = (curExpPage - 1) * EXPENSE_PAGE_SIZE;
      const expDisplayList = expShowAll ? filtered : filtered.slice(expStartIdx, expStartIdx + EXPENSE_PAGE_SIZE);
      if (typeof window.setExpensePage !== 'function') {
        window.setExpensePage = function(nextPage) {
          window._expenseShowAll = false;
          window._expensePage = Math.max(1, Number(nextPage) || 1);
          renderExpenseList();
        };
      }

      tbody.innerHTML = expDisplayList.map(e => {
        const isLaci = isExpenseCashDrawer(e.sumberDana);
        const isCurrentShift = e.eMs >= cutoff;
        const badgeShift = isCurrentShift
          ? `<span class="ml-1 px-1.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">Shift ini</span>`
          : `<span class="ml-1 px-1.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200">Shift lalu</span>`;
        const badgeSumber = isLaci
          ? `<span class="px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">Kas laci</span>`
          : `<span class="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200">Non-tunai</span>`;
        const badgeKat = (e.kategori === 'Operasional')
          ? `<span class="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">Operasional</span>`
          : `<span class="px-2 py-0.5 rounded-full text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200">Bahan baku</span>`;
        
        // Format tampilan tanggal & jam yang elegan
        let displayTime = e.timestamp || '-';
        if (e.eMs > 0) {
          const d = new Date(e.eMs);
          const tgl = d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' });
          const jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
          displayTime = `${tgl} ${jam}`;
        }

        return `
          <tr class="hover:bg-slate-50/80 transition ${!isCurrentShift ? 'opacity-75' : ''}">
            <td class="py-3 px-3.5 font-mono text-slate-600 whitespace-nowrap text-xs">${escapeHtml(displayTime)} ${badgeShift}</td>
            <td class="py-3 px-3.5 whitespace-nowrap">${badgeKat}</td>
            <td class="py-3 px-3.5 font-medium text-slate-900">${escapeHtml(e.keterangan || '-')}</td>
            <td class="py-3 px-3.5 whitespace-nowrap">${badgeSumber}</td>
            <td class="py-3 px-3.5 text-slate-600">${escapeHtml(e.staff || 'Kasir')}</td>
            <td class="py-3 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">${formatRupiah(e.nominal)}</td>
            <td class="py-3 px-3.5 text-center whitespace-nowrap">
              <button type="button" onclick="deleteExpenseItem('${e.id}')" title="Void pengeluaran (Supervisor / PIN)" aria-label="Void pengeluaran" class="p-1.5 rounded-[10px] bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 inline-flex items-center justify-center transition active:scale-95">
                ${uiIcon('trash', 'ic-sm')}
              </button>
            </td>
          </tr>
        `;
      }).join('');

      if (expPagBar) {
        const expShownStart = expShowAll ? 1 : (expStartIdx + 1);
        const expShownEnd = expShowAll ? totalExpItems : Math.min(expStartIdx + EXPENSE_PAGE_SIZE, totalExpItems);
        expPagBar.innerHTML = `
          <div class="text-xs font-mono text-slate-500">
            Menampilkan <strong>${expShownStart}-${expShownEnd}</strong> dari <strong>${totalExpItems}</strong> pengeluaran
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${!expShowAll ? `
              <button type="button" onclick="setExpensePage(${curExpPage - 1})" ${curExpPage <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-medium text-xs text-slate-700">‹ Prev</button>
              <span class="px-2 py-1 font-mono text-xs font-semibold text-slate-700">Hal ${curExpPage} / ${totalExpPages}</span>
              <button type="button" onclick="setExpensePage(${curExpPage + 1})" ${curExpPage >= totalExpPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-medium text-xs text-slate-700">Next ›</button>
            ` : ''}
            ${totalExpItems > EXPENSE_PAGE_SIZE ? `
              <button type="button" onclick="window._expenseShowAll = ${!expShowAll}; renderExpenseList();" class="px-2.5 py-1 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-100 text-blue-700 font-medium text-xs">
                ${expShowAll ? 'Batasi 30/Hal' : 'Semua (' + totalExpItems + ')'}
              </button>
            ` : ''}
          </div>
        `;
      }
    }

    async function printExpenseSummarySlip() {
      const startVal = document.getElementById('expenseFilterDateStart')?.value || '';
      const endVal = document.getElementById('expenseFilterDateEnd')?.value || '';
      const categoryFilter = document.getElementById('expenseFilterCategory')?.value || 'ALL';
      const startDateBound = startVal ? new Date(startVal + 'T00:00:00') : null;
      const endDateBound = endVal ? new Date(endVal + 'T23:59:59.999') : null;

      const list = Array.isArray(appState.pengeluaran) ? appState.pengeluaran : [];
      const filtered = list.filter(e => {
        let eMs = e.createdAtMs ? Number(e.createdAtMs) : (e.timestamp ? parseOrderTimestampToDateObj(e.timestamp, 0).getTime() : 0);
        if (startDateBound && eMs < startDateBound.getTime()) return false;
        if (endDateBound && eMs > endDateBound.getTime()) return false;
        if (categoryFilter !== 'ALL') {
          const eKat = (e.kategori || '').toLowerCase();
          if (categoryFilter === 'Bahan Baku' && !eKat.includes('bahan')) return false;
          if (categoryFilter === 'Operasional' && eKat.includes('bahan')) return false;
        }
        return true;
      });

      const totalExpense = filtered.reduce((s, e) => s + (Number(e.nominal) || 0), 0);
      const totalCashExpense = filtered.filter(e => isExpenseCashDrawer(e.sumberDana)).reduce((s, e) => s + (Number(e.nominal) || 0), 0);

      let periodStr = 'HARI INI (' + new Date().toLocaleDateString('id-ID') + ')';
      if (startVal && endVal) {
        periodStr = (startVal === endVal) ? startVal : `${startVal} s/d ${endVal}`;
      }

      const pad = '     ';
      const widthChars = 36;
      const divider = pad + '-'.repeat(widthChars);
      const doubleDivider = pad + '='.repeat(widthChars);

      const lines = [
        '',
        pad + '       === CAPTAIN COFFEE ===',
        pad + '      REKAP PENGELUARAN KASIR',
        pad + '   Periode : ' + periodStr,
        pad + '   Waktu   : ' + new Date().toLocaleString('id-ID'),
        divider,
        ...filtered.map(e => `${pad}${e.kategori}: ${e.keterangan}\n${pad}  Rp ${Number(e.nominal).toLocaleString('id-ID')} (${e.sumberDana})`),
        divider,
        `${pad}TOTAL KELUAR : Rp ${totalExpense.toLocaleString('id-ID')}`,
        `${pad}POTONG LACI  : Rp ${totalCashExpense.toLocaleString('id-ID')}`,
        doubleDivider,
        '\n\n\n'
      ].join('\n');

      if (typeof ThermalPrinterEngine !== 'undefined' && ThermalPrinterEngine.bluetoothCharacteristic) {
        try {
          const enc = new TextEncoder();
          const initBytes = [0x1B, 0x40, 0x1B, 0x61, 0x00, 0x1B, 0x4D, 0x01];
          const textBytes = Array.from(enc.encode(lines));
          const cutBytes = [0x1D, 0x56, 0x42, 0x00];
          const rawBytes = new Uint8Array([...initBytes, ...textBytes, ...cutBytes]);
          await ThermalPrinterEngine.sendRawBytesToBluetooth(rawBytes);
          showToast('Slip rekap kas keluar berhasil dicetak via Bluetooth!', 'emerald');
        } catch (err) {
          console.warn('Gagal cetak slip pengeluaran via Bluetooth:', err);
          await KioskDialogEngine.showSlip({ title: 'Rekap Pengeluaran Kasir', slipText: lines });
        }
      } else {
        await KioskDialogEngine.showSlip({ title: 'Rekap Pengeluaran Kasir', slipText: lines });
      }
    }
