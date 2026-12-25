/**
 * Captain Coffee POS & KDS — v6.0 Core Runtime Engines
 * Zero-dependency modules designed for Android RAM 2GB (Portrait & Landscape):
 *   1. DeviceTierEngine   : Auto-detects hardware tier & toggles body.lite-mode
 *   2. KioskDialogEngine  : Non-blocking modal replacements for prompt/confirm/alert + PIN pad + slips
 *   3. DomPatcher         : Keyed in-place DOM patching to prevent Kanban/KDS innerHTML thrashing
 *   4. SafeBroadcastChannel: Cross-tab sync with localStorage fallback for older WebViews
 *   5. PosMobileViewController: Portrait/small-screen catalog vs cart pane switcher inside #modalPos
 */

(function (global) {
    'use strict';

    // =========================================================================
    // 0. INLINE SVG ICON HELPER (Zero-Emoji Line Icon System)
    // =========================================================================
    function uiIcon(name, cls) {
        return `<svg class="ic${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
    }

    // =========================================================================
    // 1. DEVICE TIER ENGINE (RAM 2GB Optimization)
    // =========================================================================
    const PERF_STORAGE_KEY = 'captain_perf_mode';

    const DeviceTierEngine = {
        detectHardwareLite() {
            const mem = typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number'
                ? navigator.deviceMemory
                : null;
            const cores = typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
                ? navigator.hardwareConcurrency
                : null;
            const reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
                ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
                : false;

            const reasons = [];
            if (reducedMotion) reasons.push('prefers-reduced-motion');
            if (mem !== null && mem <= 3) reasons.push(`RAM ${mem}GB`);
            if (cores !== null && cores <= 4) reasons.push(`${cores} core`);

            // Android WebView/Browser heuristic when deviceMemory is hidden (always hidden on HTTP LAN)
            const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
            const isAndroid = /Android/i.test(ua);
            if (isAndroid && mem === null) {
                reasons.push('Android Auto-Lite');
            }

            return {
                isLite: reasons.length > 0,
                reason: reasons.length ? reasons.join(', ') : 'Hardware standar memadai',
                deviceMemory: mem,
                hardwareConcurrency: cores,
                reducedMotion
            };
        },

        getPreference() {
            try {
                const raw = localStorage.getItem(PERF_STORAGE_KEY);
                if (raw === 'auto' || raw === 'lite' || raw === 'full') return raw;
            } catch (e) { /* storage unavailable */ }
            return 'auto';
        },

        isLiteMode() {
            const pref = this.getPreference();
            if (pref === 'lite') return true;
            if (pref === 'full') return false;
            return this.detectHardwareLite().isLite;
        },

        apply() {
            const pref = this.getPreference();
            const hw = this.detectHardwareLite();
            const isLite = pref === 'lite' ? true : (pref === 'full' ? false : hw.isLite);

            global.__CAPTAIN_LITE_MODE__ = isLite;
            if (typeof document !== 'undefined' && document.body) {
                document.body.classList.toggle('lite-mode', isLite);
                document.body.setAttribute('data-perf-mode', pref);
            }
            return { pref, isLite, hw };
        },

        setPreference(mode) {
            const normalized = (mode === 'lite' || mode === 'full' || mode === 'auto') ? mode : 'auto';
            try {
                localStorage.setItem(PERF_STORAGE_KEY, normalized);
            } catch (e) { /* ignore */ }
            const state = this.apply();
            this.renderSettingsUI();
            return state;
        },

        renderSettingsUI() {
            if (typeof document === 'undefined') return;
            const container = document.getElementById('perfModeSelector');
            if (!container) return;

            const pref = this.getPreference();
            const hw = this.detectHardwareLite();
            const activeLite = this.isLiteMode();
            const hwLabel = [
                hw.deviceMemory !== null ? `${hw.deviceMemory}GB RAM` : 'RAM: N/A',
                hw.hardwareConcurrency !== null ? `${hw.hardwareConcurrency} Cores` : 'CPU: N/A'
            ].join(' · ');

            const opts = [
                {
                    id: 'auto',
                    title: 'Otomatis',
                    desc: hw.isLite ? 'Lite aktif sesuai perangkat' : 'Sesuai spesifikasi perangkat'
                },
                {
                    id: 'lite',
                    title: 'Mode Lite',
                    desc: 'Hemat RAM & tanpa animasi berat'
                },
                {
                    id: 'full',
                    title: 'Visual Penuh',
                    desc: 'Efek penuh untuk perangkat cepat'
                }
            ];

            container.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                        <div class="text-sm font-semibold text-slate-900 dark-label">Mode performa</div>
                        <div class="text-xs text-slate-500 mt-0.5">
                            ${hwLabel} · Aktif: <span class="font-semibold ${activeLite ? 'text-emerald-700' : 'text-blue-600'}">${activeLite ? 'Mode Lite' : 'Visual Penuh'}</span>
                        </div>
                    </div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-2 min-w-0">
                    ${opts.map(o => {
                        const selected = pref === o.id;
                        return `<button type="button" onclick="DeviceTierEngine.setPreference('${o.id}')"
                            class="w-full min-w-0 text-left p-3 rounded-[10px] border transition-colors ${selected
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'}">
                            <div class="text-xs font-semibold">${o.title}</div>
                            <div class="text-xs mt-0.5 ${selected ? 'text-blue-100' : 'text-slate-500'}">${o.desc}</div>
                        </button>`;
                    }).join('')}
                </div>
            `;
        },

        init() {
            const state = this.apply();
            this.renderSettingsUI();
            return state;
        }
    };

    // =========================================================================
    // 2. KIOSK DIALOG ENGINE (Zero Native prompt/confirm/alert)
    // =========================================================================
    const KioskDialogEngine = {
        _authResolve: null,
        _confirmResolve: null,
        _authState: {
            pin: '',
            maxDigits: 8,
            minDigits: 4,
            requireReason: false
        },
        _boundKeys: false,

        _escapeHtml(str) {
            return String(str == null ? '' : str)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        },

        _ensureKeyBindings() {
            if (this._boundKeys || typeof document === 'undefined') return;
            this._boundKeys = true;
            document.addEventListener('keydown', (e) => {
                const authModal = document.getElementById('modalSecurityAuth');
                const confirmModal = document.getElementById('modalSmartConfirm');
                const authOpen = authModal && !authModal.classList.contains('hidden');
                const confirmOpen = confirmModal && !confirmModal.classList.contains('hidden');

                if (!authOpen && !confirmOpen) return;

                if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
                    this.closeTopDialog();
                    return;
                }

                if (authOpen) {
                    const active = document.activeElement;
                    const isReasonInput = active && active.id === 'kioskAuthReasonInput';
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        this.submitSecurityAuth();
                        return;
                    }
                    if (!isReasonInput) {
                        if (/^[0-9]$/.test(e.key)) {
                            e.preventDefault();
                            this.handlePinDigit(e.key);
                        } else if (e.key === 'Backspace') {
                            e.preventDefault();
                            this.handlePinDigit('BACK');
                        }
                    }
                } else if (confirmOpen && e.key === 'Enter') {
                    const okBtn = document.getElementById('kioskConfirmOkBtn');
                    if (okBtn && document.activeElement !== document.getElementById('kioskConfirmCancelBtn')) {
                        e.preventDefault();
                        this.resolveConfirm(true);
                    }
                }
            }, true);
        },

        _ensureAuthDom() {
            if (typeof document === 'undefined') return null;
            let modal = document.getElementById('modalSecurityAuth');
            if (modal) return modal;

            modal = document.createElement('div');
            modal.id = 'modalSecurityAuth';
            modal.className = 'hidden fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 v6-modal-backdrop';
            modal.innerHTML = `
                <div class="w-full max-w-sm bg-white rounded-t-[20px] sm:rounded-[20px] shadow-modal border border-slate-200 overflow-hidden v6-modal-card" onclick="event.stopPropagation()">
                    <div class="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <h3 id="kioskAuthTitle" class="text-base font-semibold text-slate-900 truncate">PIN kru</h3>
                            <p id="kioskAuthSubtitle" class="text-xs text-slate-500 mt-0.5">Masukkan PIN kru</p>
                        </div>
                        <button type="button" onclick="KioskDialogEngine.cancelSecurityAuth()" aria-label="Tutup" class="w-8 h-8 rounded-[10px] bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 shrink-0">${uiIcon('x')}</button>
                    </div>
                    <div class="p-5 space-y-4 max-h-[82dvh] overflow-y-auto">
                        <div id="kioskAuthError" class="hidden text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-[10px] px-3 py-2"></div>
                        <div class="text-center py-1">
                            <div id="kioskAuthPinDots" class="flex items-center justify-center gap-2.5 min-h-[28px]"></div>
                            <div id="kioskAuthPinHint" class="text-xs text-slate-400 mt-1.5">Ketik atau tap angka</div>
                        </div>
                        <div id="kioskAuthReasonBox" class="hidden space-y-2">
                            <label for="kioskAuthReasonInput" class="block text-xs font-medium text-slate-700">Alasan</label>
                            <div id="kioskAuthReasonChips" class="flex flex-wrap gap-1.5"></div>
                            <input id="kioskAuthReasonInput" type="text" placeholder="Tulis alasan singkat..."
                                class="w-full px-3 py-2 text-xs rounded-[10px] border border-slate-300 focus:border-blue-600 focus:outline-none bg-white text-slate-800" />
                        </div>
                        <div class="grid grid-cols-3 gap-2 max-w-[260px] mx-auto">
                            ${['1','2','3','4','5','6','7','8','9'].map(n =>
                                `<button type="button" onclick="KioskDialogEngine.handlePinDigit('${n}')" class="h-12 rounded-[10px] bg-slate-50 hover:bg-slate-100 active:scale-95 text-slate-900 font-semibold text-base border border-slate-200 transition">${n}</button>`
                            ).join('')}
                            <div></div>
                            <button type="button" onclick="KioskDialogEngine.handlePinDigit('0')" class="h-12 rounded-[10px] bg-slate-50 hover:bg-slate-100 active:scale-95 text-slate-900 font-semibold text-base border border-slate-200 transition">0</button>
                            <button type="button" onclick="KioskDialogEngine.handlePinDigit('BACK')" aria-label="Hapus satu digit" class="h-12 rounded-[10px] bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center transition">${uiIcon('backspace')}</button>
                        </div>
                        <div class="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                            <button type="button" onclick="KioskDialogEngine.cancelSecurityAuth()" class="py-2.5 rounded-[10px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-sm">Batal</button>
                            <button type="button" id="kioskAuthSubmitBtn" onclick="KioskDialogEngine.submitSecurityAuth()" class="py-2.5 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm">Lanjut</button>
                        </div>
                    </div>
                </div>`;
            modal.addEventListener('click', () => this.cancelSecurityAuth());
            document.body.appendChild(modal);
            return modal;
        },

        _ensureConfirmDom() {
            if (typeof document === 'undefined') return null;
            let modal = document.getElementById('modalSmartConfirm');
            if (modal) return modal;

            modal = document.createElement('div');
            modal.id = 'modalSmartConfirm';
            modal.className = 'hidden fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4 v6-modal-backdrop';
            modal.innerHTML = `
                <div class="w-full max-w-md bg-white rounded-t-[20px] sm:rounded-[20px] shadow-modal border border-slate-200 overflow-hidden v6-modal-card" onclick="event.stopPropagation()">
                    <div id="kioskConfirmHeader" class="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
                        <h3 id="kioskConfirmTitle" class="text-base font-semibold text-slate-900">Konfirmasi</h3>
                        <button type="button" onclick="KioskDialogEngine.resolveConfirm(false)" aria-label="Tutup" class="w-8 h-8 rounded-[10px] bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 shrink-0">${uiIcon('x')}</button>
                    </div>
                    <div class="p-5 space-y-4 max-h-[82dvh] overflow-y-auto">
                        <p id="kioskConfirmMessage" class="text-sm text-slate-700 leading-relaxed whitespace-pre-line"></p>
                        <pre id="kioskConfirmSlip" class="hidden text-xs font-mono bg-slate-50 text-slate-800 border border-slate-200 rounded-[10px] p-3 overflow-x-auto whitespace-pre-wrap"></pre>
                        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            <button type="button" id="kioskConfirmCancelBtn" onclick="KioskDialogEngine.resolveConfirm(false)" class="px-4 py-2.5 rounded-[10px] bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-medium text-sm">Batal</button>
                            <button type="button" id="kioskConfirmOkBtn" onclick="KioskDialogEngine.resolveConfirm(true)" class="px-5 py-2.5 rounded-[10px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm">Lanjutkan</button>
                        </div>
                    </div>
                </div>`;
            modal.addEventListener('click', () => this.resolveConfirm(false));
            document.body.appendChild(modal);
            return modal;
        },

        _renderPinDots() {
            if (typeof document === 'undefined') return;
            const dotsEl = document.getElementById('kioskAuthPinDots');
            if (!dotsEl) return;
            const len = this._authState.pin.length;
            const totalSlots = Math.max(4, Math.min(this._authState.maxDigits, Math.max(len, 4)));
            let html = '';
            for (let i = 0; i < totalSlots; i++) {
                const filled = i < len;
                html += `<span class="w-3.5 h-3.5 rounded-full transition-all ${filled ? 'bg-blue-600 scale-110' : 'bg-slate-200'}"></span>`;
            }
            dotsEl.innerHTML = html;

            const hintEl = document.getElementById('kioskAuthPinHint');
            if (hintEl) {
                hintEl.textContent = len > 0 ? `${len} digit` : 'Ketik atau tap angka';
            }
        },

        _setAuthError(msg) {
            if (typeof document === 'undefined') return;
            const errEl = document.getElementById('kioskAuthError');
            if (!errEl) return;
            if (!msg) {
                errEl.classList.add('hidden');
                errEl.textContent = '';
            } else {
                errEl.textContent = msg;
                errEl.classList.remove('hidden');
            }
        },

        promptPin(opts) {
            const o = opts || {};
            this._ensureKeyBindings();

            // Cancel any stuck pending auth cleanly
            if (this._authResolve) {
                const prev = this._authResolve;
                this._authResolve = null;
                prev(null);
            }

            this._authState = {
                pin: o.defaultPin != null ? String(o.defaultPin) : '',
                maxDigits: o.maxDigits || 8,
                minDigits: typeof o.minDigits === 'number' ? o.minDigits : 4,
                requireReason: Boolean(o.requireReason)
            };

            const modal = this._ensureAuthDom();
            if (!modal) return Promise.resolve(null);

            const titleEl = document.getElementById('kioskAuthTitle');
            const subEl = document.getElementById('kioskAuthSubtitle');
            const submitEl = document.getElementById('kioskAuthSubmitBtn');
            const reasonBox = document.getElementById('kioskAuthReasonBox');
            const reasonInput = document.getElementById('kioskAuthReasonInput');
            const chipsEl = document.getElementById('kioskAuthReasonChips');

            if (titleEl) titleEl.textContent = o.title || 'PIN kru';
            if (subEl) subEl.textContent = o.subtitle || 'Masukkan PIN kru';
            if (submitEl) submitEl.textContent = o.confirmText || 'Lanjut';

            this._setAuthError('');
            this._renderPinDots();

            if (reasonBox && reasonInput && chipsEl) {
                if (this._authState.requireReason || (Array.isArray(o.reasonChips) && o.reasonChips.length > 0)) {
                    reasonBox.classList.remove('hidden');
                    reasonInput.value = o.defaultReason || '';
                    const chips = Array.isArray(o.reasonChips) && o.reasonChips.length
                        ? o.reasonChips
                        : ['Salah input', 'Batal pesanan', 'Diskon khusus'];
                    chipsEl.innerHTML = chips.map(ch =>
                        `<button type="button" onclick="KioskDialogEngine.selectReasonChip('${this._escapeHtml(ch)}')" class="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 text-xs font-medium border border-slate-200 transition">${this._escapeHtml(ch)}</button>`
                    ).join('');
                } else {
                    reasonBox.classList.add('hidden');
                    reasonInput.value = '';
                    chipsEl.innerHTML = '';
                }
            }

            modal.classList.remove('hidden');

            return new Promise((resolve) => {
                this._authResolve = resolve;
            });
        },

        selectReasonChip(text) {
            if (typeof document === 'undefined') return;
            const input = document.getElementById('kioskAuthReasonInput');
            if (input) {
                input.value = text;
                this._setAuthError('');
            }
        },

        handlePinDigit(d) {
            const action = String(d);
            this._setAuthError('');
            if (action === 'CLEAR') {
                this._authState.pin = '';
            } else if (action === 'BACK') {
                this._authState.pin = this._authState.pin.slice(0, -1);
            } else if (action === 'SUBMIT') {
                this.submitSecurityAuth();
                return;
            } else if (/^[0-9]$/.test(action)) {
                if (this._authState.pin.length < this._authState.maxDigits) {
                    this._authState.pin += action;
                }
            }
            this._renderPinDots();
        },

        submitSecurityAuth() {
            const pin = this._authState.pin.trim();
            if (pin.length < this._authState.minDigits) {
                this._setAuthError(`PIN minimal ${this._authState.minDigits} digit.`);
                return;
            }
            const reasonInput = typeof document !== 'undefined' ? document.getElementById('kioskAuthReasonInput') : null;
            const reason = reasonInput ? reasonInput.value.trim() : '';
            if (this._authState.requireReason && !reason) {
                this._setAuthError('Harap pilih atau isi alasan terlebih dahulu.');
                if (reasonInput) reasonInput.focus();
                return;
            }

            const resolve = this._authResolve;
            this._authResolve = null;
            this._authState.pin = '';
            const modal = typeof document !== 'undefined' ? document.getElementById('modalSecurityAuth') : null;
            if (modal) modal.classList.add('hidden');

            if (resolve) resolve({ ok: true, pin, reason });
        },

        cancelSecurityAuth() {
            const resolve = this._authResolve;
            this._authResolve = null;
            this._authState.pin = '';
            const modal = typeof document !== 'undefined' ? document.getElementById('modalSecurityAuth') : null;
            if (modal) modal.classList.add('hidden');
            if (resolve) resolve(null);
        },

        _openConfirmModal(opts) {
            const o = opts || {};
            this._ensureKeyBindings();

            if (this._confirmResolve) {
                const prev = this._confirmResolve;
                this._confirmResolve = null;
                prev(false);
            }

            const modal = this._ensureConfirmDom();
            if (!modal) return Promise.resolve(false);

            const headerEl = document.getElementById('kioskConfirmHeader');
            const titleEl = document.getElementById('kioskConfirmTitle');
            const msgEl = document.getElementById('kioskConfirmMessage');
            const slipEl = document.getElementById('kioskConfirmSlip');
            const cancelBtn = document.getElementById('kioskConfirmCancelBtn');
            const okBtn = document.getElementById('kioskConfirmOkBtn');

            const tone = o.tone || 'info';
            if (headerEl) {
                headerEl.className = `px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-2 ${
                    tone === 'danger' ? 'border-t-4 border-t-rose-500' : (tone === 'warning' ? 'border-t-4 border-t-amber-500' : '')
                }`;
            }
            if (titleEl) titleEl.textContent = o.title || 'Konfirmasi';
            if (msgEl) {
                msgEl.textContent = o.message || '';
                msgEl.classList.toggle('hidden', !o.message);
            }
            if (slipEl) {
                if (o.slipText) {
                    slipEl.textContent = o.slipText;
                    slipEl.classList.remove('hidden');
                } else {
                    slipEl.textContent = '';
                    slipEl.classList.add('hidden');
                }
            }
            if (cancelBtn) {
                cancelBtn.textContent = o.cancelText || 'Batal';
                cancelBtn.classList.toggle('hidden', Boolean(o.hideCancel));
            }
            if (okBtn) {
                okBtn.textContent = o.confirmText || 'Lanjutkan';
                okBtn.className = `px-5 py-2.5 rounded-[10px] font-semibold text-sm text-white ${
                    tone === 'danger' ? 'bg-rose-600 hover:bg-rose-700' :
                    (tone === 'warning' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-600 hover:bg-blue-700')
                }`;
            }

            modal.classList.remove('hidden');

            return new Promise((resolve) => {
                this._confirmResolve = resolve;
            });
        },

        confirm(opts) {
            return this._openConfirmModal(Object.assign({ hideCancel: false }, opts || {}));
        },

        alert(opts) {
            const o = typeof opts === 'string' ? { message: opts } : (opts || {});
            return this._openConfirmModal({
                title: o.title || 'Informasi',
                message: o.message || '',
                confirmText: o.okText || 'Mengerti',
                tone: o.tone || 'info',
                hideCancel: true
            });
        },

        showSlip(opts) {
            const o = opts || {};
            return this._openConfirmModal({
                title: o.title || 'Ringkasan Slip',
                message: o.message || '',
                slipText: o.slipText || '',
                confirmText: o.confirmText || 'Tutup',
                tone: o.tone || 'info',
                hideCancel: true
            });
        },

        resolveConfirm(ok) {
            const resolve = this._confirmResolve;
            this._confirmResolve = null;
            const modal = typeof document !== 'undefined' ? document.getElementById('modalSmartConfirm') : null;
            if (modal) modal.classList.add('hidden');
            if (resolve) resolve(Boolean(ok));
        },

        isOpen() {
            if (typeof document === 'undefined') return false;
            const a = document.getElementById('modalSecurityAuth');
            const c = document.getElementById('modalSmartConfirm');
            return Boolean((a && !a.classList.contains('hidden')) || (c && !c.classList.contains('hidden')));
        },

        closeTopDialog() {
            if (typeof document === 'undefined') return false;
            const a = document.getElementById('modalSecurityAuth');
            if (a && !a.classList.contains('hidden')) {
                this.cancelSecurityAuth();
                return true;
            }
            const c = document.getElementById('modalSmartConfirm');
            if (c && !c.classList.contains('hidden')) {
                this.resolveConfirm(false);
                return true;
            }
            return false;
        }
    };

    // =========================================================================
    // 3. DOM PATCHER (Keyed Reconciliation + Signature Guard)
    // =========================================================================
    const DomPatcher = {
        _templateEl: null,

        _createElementFromHtml(html) {
            if (typeof document === 'undefined') return null;
            if (!this._templateEl) {
                this._templateEl = document.createElement('template');
            }
            this._templateEl.innerHTML = String(html || '').trim();
            return this._templateEl.content.firstElementChild;
        },

        patchHtmlIfChanged(el, sig, renderHtml) {
            if (!el) return false;
            const nextSig = String(sig == null ? '' : sig);
            if (el.__patchSig === nextSig) return false;
            el.innerHTML = typeof renderHtml === 'function' ? renderHtml() : String(renderHtml || '');
            el.__patchSig = nextSig;
            return true;
        },

        patchKeyedList(container, items, getKey, getSig, renderHtml, emptyHtml) {
            if (!container) return { updated: 0, skipped: 0, removed: 0 };

            const list = Array.isArray(items) ? items : [];
            if (list.length === 0) {
                const emptyKey = '__EMPTY__:' + String(emptyHtml || '');
                if (container.__patchEmptySig === emptyKey) {
                    return { updated: 0, skipped: 0, removed: 0 };
                }
                container.innerHTML = emptyHtml || '';
                container.__patchEmptySig = emptyKey;
                return { updated: 1, skipped: 0, removed: 0 };
            }

            if (container.__patchEmptySig) {
                container.innerHTML = '';
                container.__patchEmptySig = '';
            }

            // Index current keyed child nodes
            const existingMap = new Map();
            const staleNodes = [];
            const children = Array.from(container.children || []);
            for (let i = 0; i < children.length; i++) {
                const child = children[i];
                const k = child.getAttribute ? child.getAttribute('data-patch-key') : null;
                if (k !== null && k !== undefined && k !== '') {
                    existingMap.set(k, child);
                } else {
                    staleNodes.push(child);
                }
            }
            for (let i = 0; i < staleNodes.length; i++) {
                if (staleNodes[i].parentNode === container) {
                    container.removeChild(staleNodes[i]);
                }
            }

            let updated = 0;
            let skipped = 0;
            const seenKeys = new Set();
            const desiredNodes = [];

            for (let i = 0; i < list.length; i++) {
                const item = list[i];
                const key = String(getKey(item, i));
                const sig = String(getSig(item, i));
                seenKeys.add(key);

                let node = existingMap.get(key);
                if (node && node.__patchSig === sig) {
                    skipped++;
                } else {
                    const html = renderHtml(item, i);
                    const fresh = this._createElementFromHtml(html);
                    if (fresh) {
                        fresh.setAttribute('data-patch-key', key);
                        fresh.__patchSig = sig;
                        if (node && node.parentNode === container) {
                            container.replaceChild(fresh, node);
                        }
                        node = fresh;
                        updated++;
                    } else if (!node) {
                        continue;
                    }
                }
                desiredNodes.push(node);
            }

            // Remove deleted items
            let removed = 0;
            existingMap.forEach((node, key) => {
                if (!seenKeys.has(key) && node.parentNode === container) {
                    container.removeChild(node);
                    removed++;
                }
            });

            // Reorder minimally to match desiredNodes sequence
            for (let i = 0; i < desiredNodes.length; i++) {
                const target = desiredNodes[i];
                const currentAtPos = container.children ? container.children[i] : null;
                if (currentAtPos !== target) {
                    container.insertBefore(target, currentAtPos || null);
                }
            }

            return { updated, skipped, removed };
        }
    };

    // =========================================================================
    // 4. SAFE BROADCAST CHANNEL (With localStorage Fallback for Legacy WebView)
    // =========================================================================
    function SafeBroadcastChannel(name) {
        this.name = String(name || 'captain_pos_bus');
        this.onmessage = null;
        this._native = null;
        this._storageHandler = null;
        this._storageKey = '__captain_bc_' + this.name;
        this._instanceId = Math.random().toString(36).slice(2) + '_' + Date.now();
        this.mode = 'none';

        if (typeof global.BroadcastChannel === 'function') {
            try {
                this._native = new global.BroadcastChannel(this.name);
                this.mode = 'native';
                this._native.onmessage = (ev) => {
                    if (typeof this.onmessage === 'function') this.onmessage(ev);
                };
                return;
            } catch (e) {
                this._native = null;
            }
        }

        if (typeof global.addEventListener === 'function' && typeof localStorage !== 'undefined') {
            this.mode = 'storage';
            this._storageHandler = (ev) => {
                if (ev.key !== this._storageKey || !ev.newValue) return;
                try {
                    const envelope = JSON.parse(ev.newValue);
                    if (!envelope || envelope.sender === this._instanceId) return;
                    if (typeof this.onmessage === 'function') {
                        this.onmessage({ data: envelope.data, type: 'message' });
                    }
                } catch (err) { /* ignore malformed packet */ }
            };
            global.addEventListener('storage', this._storageHandler);
        }
    }

    SafeBroadcastChannel.prototype.postMessage = function (data) {
        if (this._native) {
            try {
                this._native.postMessage(data);
                return;
            } catch (e) { /* fall through if closed */ }
        }
        if (this.mode === 'storage' && typeof localStorage !== 'undefined') {
            try {
                const payload = JSON.stringify({
                    sender: this._instanceId,
                    ts: Date.now(),
                    nonce: Math.random().toString(36).slice(2, 8),
                    data
                });
                localStorage.setItem(this._storageKey, payload);
            } catch (e) { /* storage quota or private mode */ }
        }
    };

    SafeBroadcastChannel.prototype.close = function () {
        if (this._native) {
            try { this._native.close(); } catch (e) { /* ignore */ }
            this._native = null;
        }
        if (this._storageHandler && typeof global.removeEventListener === 'function') {
            global.removeEventListener('storage', this._storageHandler);
            this._storageHandler = null;
        }
    };

    // =========================================================================
    // 5. POS MOBILE VIEW CONTROLLER (Portrait Catalog / Cart Switcher)
    // =========================================================================
    const PosMobileViewController = {
        _pane: 'catalog',

        getPane() {
            return this._pane;
        },

        setPane(pane) {
            const next = pane === 'cart' ? 'cart' : 'catalog';
            this._pane = next;
            if (typeof document === 'undefined') return next;

            const modal = document.getElementById('modalPos');
            if (modal) {
                modal.setAttribute('data-mobile-pane', next);
            }

            const tabCatalog = document.getElementById('posTabCatalogBtn');
            const tabCart = document.getElementById('posTabCartBtn');
            const activeCls = 'bg-blue-600 text-white';
            const idleCls = 'bg-transparent text-slate-600 hover:text-slate-900';

            if (tabCatalog) {
                tabCatalog.className = `flex-1 py-2 px-3 rounded-[10px] text-xs font-semibold transition flex items-center justify-center gap-1.5 ${next === 'catalog' ? activeCls : idleCls}`;
            }
            if (tabCart) {
                tabCart.className = `flex-1 py-2 px-3 rounded-[10px] text-xs font-semibold transition flex items-center justify-center gap-1.5 ${next === 'cart' ? activeCls : idleCls}`;
            }
            return next;
        },

        syncBadges(cartCount, totalFormatted) {
            if (typeof document === 'undefined') return;
            const badge = document.getElementById('posMobileCartBadge');
            const totalEl = document.getElementById('posMobileCartTotal');
            const countNum = Number(cartCount || 0);
            if (badge) {
                badge.textContent = String(countNum);
                badge.classList.toggle('hidden', countNum <= 0);
            }
            if (totalEl && totalFormatted !== undefined) {
                totalEl.textContent = String(totalFormatted);
            }
        }
    };

    // =========================================================================
    // 6. VISION ACCESSIBILITY ENGINE (Dukungan Mata Minus & Anti-Silau)
    // =========================================================================
    const VISION_STORAGE_KEY = 'captain_vision_prefs';

    const VisionAccessibilityEngine = {
        getPrefs() {
            const defaults = { textScale: 'normal', highContrast: false, warmScreen: false };
            try {
                const raw = localStorage.getItem(VISION_STORAGE_KEY);
                if (!raw) return defaults;
                const parsed = JSON.parse(raw);
                const scale = (parsed.textScale === 'large' || parsed.textScale === 'xlarge') ? parsed.textScale : 'normal';
                return {
                    textScale: scale,
                    highContrast: Boolean(parsed.highContrast),
                    warmScreen: Boolean(parsed.warmScreen)
                };
            } catch (e) {
                return defaults;
            }
        },

        _savePrefs(prefs) {
            try {
                localStorage.setItem(VISION_STORAGE_KEY, JSON.stringify(prefs));
            } catch (e) { /* ignore */ }
        },

        apply() {
            const p = this.getPrefs();
            if (typeof document !== 'undefined') {
                const root = document.documentElement;
                if (root && root.classList) {
                    root.classList.toggle('vision-scale-large', p.textScale === 'large');
                    root.classList.toggle('vision-scale-xlarge', p.textScale === 'xlarge');
                }
                if (document.body && document.body.classList) {
                    document.body.classList.toggle('vision-high-contrast', Boolean(p.highContrast));
                    document.body.classList.toggle('vision-warm-screen', Boolean(p.warmScreen));
                }
            }
            this.updateHeaderPill(p);
            return p;
        },

        updateHeaderPill(prefs) {
            if (typeof document === 'undefined') return;
            const p = prefs || this.getPrefs();
            const btn = document.getElementById('btnHeaderUiScale');
            const lbl = document.getElementById('headerUiScaleText');
            if (lbl) {
                lbl.textContent = p.textScale === 'xlarge' ? 'Aa++' : (p.textScale === 'large' ? 'Aa+' : 'Aa');
            }
            if (btn) {
                const isScaled = p.textScale !== 'normal';
                btn.className = isScaled
                    ? 'cursor-pointer inline-flex items-center justify-center whitespace-nowrap shrink-0 gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-blue-600 text-white border border-blue-600 transition'
                    : 'cursor-pointer inline-flex items-center justify-center whitespace-nowrap shrink-0 gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition';
            }
        },

        cycleScale() {
            const cur = this.getPrefs().textScale;
            const next = cur === 'normal' ? 'large' : (cur === 'large' ? 'xlarge' : 'normal');
            const applied = this.setScale(next);
            if (typeof global.showToast === 'function') {
                const msg = next === 'xlarge'
                    ? 'Ukuran teks: Ekstra Besar (125%)'
                    : (next === 'large' ? 'Ukuran teks: Besar (112%)' : 'Ukuran teks: Normal (100%)');
                global.showToast(msg, 'blue');
            }
            return applied;
        },

        setScale(scale) {
            const p = this.getPrefs();
            p.textScale = (scale === 'large' || scale === 'xlarge') ? scale : 'normal';
            this._savePrefs(p);
            const applied = this.apply();
            this.renderSettingsUI();
            return applied;
        },

        toggleHighContrast() {
            const p = this.getPrefs();
            p.highContrast = !p.highContrast;
            this._savePrefs(p);
            const applied = this.apply();
            this.renderSettingsUI();
            return applied;
        },

        toggleWarmScreen() {
            const p = this.getPrefs();
            p.warmScreen = !p.warmScreen;
            this._savePrefs(p);
            const applied = this.apply();
            this.renderSettingsUI();
            return applied;
        },

        reset() {
            const p = { textScale: 'normal', highContrast: false, warmScreen: false };
            this._savePrefs(p);
            const applied = this.apply();
            this.renderSettingsUI();
            return applied;
        },

        renderSettingsUI() {
            if (typeof document === 'undefined') return;
            const container = document.getElementById('visionAccessSelector');
            if (!container) return;

            const p = this.getPrefs();
            const scales = [
                { id: 'normal', title: 'Normal (100%)', desc: 'Ukuran teks standar' },
                { id: 'large', title: 'Besar (112%)', desc: 'Lebih nyaman dibaca' },
                { id: 'xlarge', title: 'Ekstra Besar (125%)', desc: 'Optimal untuk mata minus' }
            ];

            container.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                        <div class="text-sm font-semibold text-slate-900 dark-label">Ukuran teks &amp; kontras</div>
                        <div class="text-xs text-slate-500 mt-0.5">Sesuaikan keterbacaan layar tablet</div>
                    </div>
                    <button type="button" onclick="VisionAccessibilityEngine.reset()" class="px-2.5 py-1 rounded-[10px] bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-medium">Reset</button>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3 min-w-0">
                    ${scales.map(s => {
                        const active = p.textScale === s.id;
                        return `<button type="button" onclick="VisionAccessibilityEngine.setScale('${s.id}')"
                            class="w-full min-w-0 text-left p-3 rounded-[10px] border transition-colors ${active
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'}">
                            <div class="text-xs font-semibold">${s.title}</div>
                            <div class="text-xs mt-0.5 ${active ? 'text-blue-100' : 'text-slate-500'}">${s.desc}</div>
                        </button>`;
                    }).join('')}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                    <button type="button" onclick="VisionAccessibilityEngine.toggleHighContrast()"
                        class="w-full min-w-0 text-left p-3 rounded-[10px] border flex items-center justify-between gap-2 ${p.highContrast
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'}">
                        <div class="min-w-0">
                            <div class="text-xs font-semibold">Kontras Tajam</div>
                            <div class="text-xs ${p.highContrast ? 'text-slate-300' : 'text-slate-500'}">Pertegas teks &amp; garis</div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${p.highContrast ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}">${p.highContrast ? 'Aktif' : 'Mati'}</span>
                    </button>
                    <button type="button" onclick="VisionAccessibilityEngine.toggleWarmScreen()"
                        class="w-full min-w-0 text-left p-3 rounded-[10px] border flex items-center justify-between gap-2 ${p.warmScreen
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-amber-300'}">
                        <div class="min-w-0">
                            <div class="text-xs font-semibold">Latar Hangat</div>
                            <div class="text-xs ${p.warmScreen ? 'text-amber-100' : 'text-slate-500'}">Kurangi silau layar</div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full text-xs font-medium shrink-0 ${p.warmScreen ? 'bg-white text-amber-700' : 'bg-slate-100 text-slate-600'}">${p.warmScreen ? 'Aktif' : 'Mati'}</span>
                    </button>
                </div>
            `;
        },

        init() {
            const p = this.apply();
            this.renderSettingsUI();
            return p;
        }
    };

    global.uiIcon = uiIcon;
    global.icon = uiIcon;
    global.DeviceTierEngine = DeviceTierEngine;
    global.KioskDialogEngine = KioskDialogEngine;
    global.DomPatcher = DomPatcher;
    global.SafeBroadcastChannel = SafeBroadcastChannel;
    global.PosMobileViewController = PosMobileViewController;
    global.VisionAccessibilityEngine = VisionAccessibilityEngine;
})(typeof window !== 'undefined' ? window : globalThis);
