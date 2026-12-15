import { SUPABASE_CONFIG, isSupabaseConfigured } from './supabase.config.js';
import { sound } from './sound.js';

const CLASSROOM_STORAGE_KEY = 'quizzverse_classroom_v2';

async function sbRequest(path, { method = 'GET', body = null } = {}) {
  const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_CONFIG.anonKey,
      Authorization: `Bearer ${SUPABASE_CONFIG.anonKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: body ? JSON.stringify(body) : null
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Supabase error (${res.status}): ${errText}`);
  }
  return res.status === 204 ? null : res.json();
}

export class ClassroomManager {
  constructor(getActivePackFn, applyPackFn, onSessionStateChangeFn = null, verifyPinFn = null) {
    this.getActivePackFn = getActivePackFn;
    this.applyPackFn = applyPackFn;
    this.onSessionStateChangeFn = onSessionStateChangeFn;
    this.verifyPinFn = verifyPinFn;
    this.state = this.loadState();
    this.bindEvents();
    this.updateHeaderBadge();
    this.syncSessionLockBanner();
    this.checkHashClassCode();
    this.subscribeRealtime();
  }

  loadState() {
    const initial = {
      activeStudent: null,
      classes: {
        K7M2QX: {
          code: 'K7M2QX',
          title: 'Kelas Contoh - Eksplorasi Ilmu',
          status: 'live',
          pack: null,
          members: [],
          submissions: []
        }
      }
    };
    try {
      const raw = localStorage.getItem(CLASSROOM_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const classes = parsed.classes && Object.keys(parsed.classes).length ? parsed.classes : initial.classes;
        Object.values(classes).forEach((room) => {
          if (!Array.isArray(room.members)) room.members = [];
          if (!Array.isArray(room.submissions)) room.submissions = [];
        });
        return {
          activeStudent: parsed.activeStudent || null,
          classes
        };
      }
    } catch (_) {}
    return initial;
  }

  saveState() {
    try {
      localStorage.setItem(CLASSROOM_STORAGE_KEY, JSON.stringify(this.state));
    } catch (_) {}
  }

  generateClassCode(length = 6) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < length; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return this.state.classes[code] ? this.generateClassCode(length) : code;
  }

  getActiveClassStatus() {
    const student = this.state.activeStudent;
    if (!student) return 'live';
    return this.state.classes[student.classCode]?.status || 'live';
  }

  isGameplayPausedByTeacher() {
    if (!this.state.activeStudent) return false;
    const st = this.getActiveClassStatus();
    return st === 'lobby' || st === 'ended';
  }

  syncSessionLockBanner() {
    const banner = document.getElementById('session-lobby-banner');
    const titleEl = document.getElementById('lobby-banner-title');
    const descEl = document.getElementById('lobby-banner-desc');
    const st = this.getActiveClassStatus();
    const paused = this.isGameplayPausedByTeacher();

    if (banner) {
      banner.classList.toggle('hidden', !paused);
      if (this.state.activeStudent && titleEl && descEl) {
        const code = this.escapeHtml(this.state.activeStudent.classCode);
        if (st === 'ended') {
          titleEl.innerHTML = `⏹ Permainan Dihentikan Guru (<span>${code}</span>)`;
          descEl.innerHTML = `Waktu habis! Seluruh progres dan nilai Anda telah direkap oleh guru.`;
        } else {
          titleEl.innerHTML = `⏳ Ruang Tunggu Kelas (<span>${code}</span>)`;
          descEl.innerHTML = `Menunggu guru menekan <strong>Mulai Permainan</strong> di dashboard kelas.`;
        }
      }
    }
    if (typeof this.onSessionStateChangeFn === 'function') {
      this.onSessionStateChangeFn(paused, st);
    }
  }

  updateHeaderBadge() {
    const badge = document.getElementById('ui-class-badge');
    if (!badge) return;
    if (this.state.activeStudent) {
      const { classCode, name, absen } = this.state.activeStudent;
      const st = this.getActiveClassStatus();
      const statusLabel = st === 'live' ? '● Aktif' : st === 'ended' ? '⏹ Selesai' : '⏳ Menunggu Guru';
      badge.textContent = `🏫 ${classCode} • ${name}${absen ? ` (#${absen})` : ''} [${statusLabel}]`;
      badge.classList.remove('hidden');
    } else {
      badge.textContent = '';
      badge.classList.add('hidden');
    }
  }

  checkHashClassCode() {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#k=')) return;
    const code = decodeURIComponent(hash.slice(3)).trim().toUpperCase();
    if (code) this.openJoinModal(code);
  }

  openJoinModal(prefillCode = '') {
    const modal = document.getElementById('join-class-modal');
    if (!modal) return;
    document.getElementById('input-class-code').value = prefillCode || this.state.activeStudent?.classCode || '';
    document.getElementById('input-student-name').value = this.state.activeStudent?.name || '';
    document.getElementById('input-student-absen').value = this.state.activeStudent?.absen || '';
    const statusEl = document.getElementById('join-class-status');
    if (statusEl) statusEl.textContent = '';
    modal.classList.remove('hidden');
  }

  async joinClassAsync(codeRaw, nameRaw, absenRaw) {
    const code = String(codeRaw || '').trim().toUpperCase();
    const name = String(nameRaw || '').trim();
    const absen = String(absenRaw || '').trim();
    const statusEl = document.getElementById('join-class-status');

    if (!code || !name) {
      if (statusEl) {
        statusEl.textContent = 'Kode kelas dan nama panggilan wajib diisi.';
        statusEl.style.color = '#f87171';
      }
      return;
    }

    let room = this.state.classes[code];

    if (isSupabaseConfigured()) {
      try {
        const rows = await sbRequest(`classes?code=eq.${encodeURIComponent(code)}&select=*`);
        if (!rows || rows.length === 0) {
          if (statusEl) {
            statusEl.textContent = `Kode kelas "${code}" tidak ditemukan di server.`;
            statusEl.style.color = '#f87171';
          }
          return;
        }
        room = {
          code: rows[0].code,
          title: rows[0].title,
          status: rows[0].status || 'live',
          pack: rows[0].pack,
          members: room?.members || [],
          submissions: room?.submissions || []
        };
        this.state.classes[code] = room;
      } catch (err) {
        console.error('Gagal memuat kelas:', err);
        if (statusEl) {
          statusEl.textContent = 'Gagal menghubungkan ke server kelas. Cek Console (F12).';
          statusEl.style.color = '#f87171';
        }
        return;
      }
    } else if (!room) {
      if (statusEl) {
        statusEl.textContent = `Kode kelas "${code}" tidak ditemukan. Coba K7M2QX atau buat kelas baru.`;
        statusEl.style.color = '#f87171';
      }
      return;
    }

    const cleanAbsen = absen || '-';
    if (!Array.isArray(room.members)) room.members = [];
    const existsLocal = room.members.some(
      (m) => m.name.toLowerCase() === name.toLowerCase() && (m.absen || '-') === cleanAbsen
    );
    if (!existsLocal) {
      room.members.unshift({
        name,
        absen: cleanAbsen,
        progressStatus: 'joined',
        joinedAt: new Date().toLocaleTimeString('id-ID')
      });
    }

    this.state.activeStudent = { classCode: code, name, absen };
    if (room.pack && typeof this.applyPackFn === 'function') {
      this.applyPackFn(room.pack);
    }

    this.saveState();
    this.updateHeaderBadge();
    this.syncSessionLockBanner();

    if (isSupabaseConfigured()) {
      try {
        await sbRequest('class_members', {
          method: 'POST',
          body: { class_code: code, student_name: name, absen: cleanAbsen, progress_status: 'joined' }
        });
      } catch (err) {
        console.warn('Gagal mencatat kehadiran di class_members:', err);
      }
    }

    sound.sfxStartGame();
    document.getElementById('join-class-modal')?.classList.add('hidden');
  }

  leaveClass() {
    this.state.activeStudent = null;
    this.saveState();
    this.updateHeaderBadge();
    this.syncSessionLockBanner();
    document.getElementById('join-class-modal')?.classList.add('hidden');
  }

  async updateStudentProgressStatusAsync(progressStatus) {
    const student = this.state.activeStudent;
    if (!student) return;
    const cleanAbsen = student.absen || '-';

    const room = this.state.classes[student.classCode];
    if (room && Array.isArray(room.members)) {
      const target = room.members.find(
        (m) => m.name.toLowerCase() === student.name.toLowerCase() && (m.absen || '-') === cleanAbsen
      );
      if (target) target.progressStatus = progressStatus;
      this.saveState();
    }

    if (isSupabaseConfigured()) {
      try {
        await sbRequest(
          `class_members?class_code=eq.${encodeURIComponent(student.classCode)}&student_name=eq.${encodeURIComponent(student.name)}&absen=eq.${encodeURIComponent(cleanAbsen)}`,
          {
            method: 'PATCH',
            body: { progress_status: progressStatus }
          }
        );
      } catch (err) {
        console.warn('Gagal memperbarui status pengerjaan siswa:', err);
      }
    }
  }

  async setClassStatusAsync(code, nextStatus) {
    const room = this.state.classes[code];
    if (!room) return;
    room.status = nextStatus;
    this.saveState();

    if (isSupabaseConfigured()) {
      try {
        await sbRequest(`classes?code=eq.${encodeURIComponent(code)}`, {
          method: 'PATCH',
          body: { status: nextStatus }
        });
      } catch (err) {
        console.error('Gagal mengubah status kelas:', err);
        alert('Gagal memperbarui status kelas ke server. Cek Console (F12).');
      }
    }

    this.updateHeaderBadge();
    this.syncSessionLockBanner();
    this.renderSessionStatusBadge(code);
    if (nextStatus === 'live') sound.sfxStartGame();
  }

  async stopAndRecapSessionAsync(code) {
    await this.setClassStatusAsync(code, 'ended');
    await this.refreshTeacherMonitor(code);
    alert(`Permainan di kelas ${code} dihentikan dan seluruh progres siswa telah direkap.`);
  }

  async clearSessionDataAsync(code) {
    if (!confirm(`Bersihkan semua nilai dan reset status siswa pada kelas ${code}?`)) return;
    const room = this.state.classes[code];
    if (room) {
      room.submissions = [];
      room.members = (room.members || []).map((m) => ({ ...m, progressStatus: 'joined' }));
      this.saveState();
    }
    if (isSupabaseConfigured()) {
      try {
        await sbRequest(`submissions?class_code=eq.${encodeURIComponent(code)}`, { method: 'DELETE' });
        await sbRequest(`class_members?class_code=eq.${encodeURIComponent(code)}`, {
          method: 'PATCH',
          body: { progress_status: 'joined' }
        });
      } catch (err) {
        console.error('Gagal membersihkan sesi di server:', err);
      }
    }
    await this.refreshTeacherMonitor(code);
  }

  async deleteClassAsync(code) {
    if (Object.keys(this.state.classes).length <= 1) {
      return alert('Minimal harus tersisa 1 kelas di daftar.');
    }
    if (!confirm(`Hapus permanen kelas ${code} beserta seluruh data nilainya?`)) return;

    delete this.state.classes[code];
    if (this.state.activeStudent?.classCode === code) {
      this.state.activeStudent = null;
    }
    this.saveState();
    this.updateHeaderBadge();
    this.syncSessionLockBanner();

    if (isSupabaseConfigured()) {
      try {
        await sbRequest(`submissions?class_code=eq.${encodeURIComponent(code)}`, { method: 'DELETE' });
        await sbRequest(`class_members?class_code=eq.${encodeURIComponent(code)}`, { method: 'DELETE' });
        await sbRequest(`classes?code=eq.${encodeURIComponent(code)}`, { method: 'DELETE' });
      } catch (err) {
        console.error('Gagal menghapus kelas di Supabase:', err);
      }
    }
    await this.openReportModal();
  }

  async updateClassPackAsync(code) {
    const room = this.state.classes[code];
    if (!room || typeof this.getActivePackFn !== 'function') return;

    const latestPack = structuredClone(this.getActivePackFn());
    room.pack = latestPack;
    this.saveState();

    if (isSupabaseConfigured()) {
      try {
        await sbRequest(`classes?code=eq.${encodeURIComponent(code)}`, {
          method: 'PATCH',
          body: { pack: latestPack }
        });
      } catch (err) {
        console.error('Gagal memperbarui paket soal kelas:', err);
        alert('Gagal menyimpan soal ke kelas di server. Cek Console (F12).');
        return;
      }
    }
    alert(`Paket soal terbaru berhasil diperbarui untuk kelas ${code}!`);
  }

  renderSessionStatusBadge(code) {
    const el = document.getElementById('session-status-indicator');
    const startBtn = document.getElementById('btn-start-session');
    const holdBtn = document.getElementById('btn-hold-session');
    const stopBtn = document.getElementById('btn-stop-session');
    const st = this.state.classes[code]?.status || 'live';

    if (el) {
      if (st === 'live') {
        el.textContent = 'Status: ● PERMAINAN DIMULAI (AKTIF)';
        el.className = 'session-chip is-live';
      } else if (st === 'ended') {
        el.textContent = 'Status: ⏹ PERMAINAN DIHENTIKAN (TEREKAP)';
        el.className = 'session-chip is-ended';
      } else {
        el.textContent = 'Status: ⏳ RUANG TUNGGU (DITAHAN GURU)';
        el.className = 'session-chip is-lobby';
      }
    }
    if (startBtn) startBtn.disabled = st === 'live';
    if (holdBtn) holdBtn.disabled = st === 'lobby';
    if (stopBtn) stopBtn.disabled = st === 'ended';
  }

  async recordQuizResultAsync({ mapelName, score, total, xp, coins }) {
    const student = this.state.activeStudent;
    if (!student) return;

    const safeTotal = Math.max(1, Number(total) || 1);
    const safeScore = Math.max(0, Number(score) || 0);
    const percentage = Math.round((safeScore / safeTotal) * 100);

    const payload = {
      class_code: student.classCode,
      student_name: student.name,
      absen: student.absen || '-',
      mapel_name: mapelName || 'Gedung Kuis',
      score: safeScore,
      total: safeTotal,
      percentage,
      xp: Number(xp) || 0,
      coins: Number(coins) || 0
    };

    const room = this.state.classes[student.classCode];
    if (room) {
      if (!Array.isArray(room.submissions)) room.submissions = [];
      room.submissions.unshift({
        id: 'local_' + Date.now(),
        classCode: payload.class_code,
        studentName: payload.student_name,
        absen: payload.absen,
        mapelName: payload.mapel_name,
        score: payload.score,
        total: payload.total,
        percentage: payload.percentage,
        xp: payload.xp,
        coins: payload.coins,
        submittedAt: new Date().toLocaleString('id-ID')
      });
      this.saveState();
    }

    if (isSupabaseConfigured()) {
      try {
        await sbRequest('submissions', { method: 'POST', body: payload });
      } catch (err) {
        console.error('Gagal kirim nilai ke Supabase:', err);
        alert('Gagal menyimpan nilai ke server kelas. Cek Console (F12).');
      }
    }

    await this.updateStudentProgressStatusAsync('done');
  }

  async createNewClassAsync(titleInput) {
    const code = this.generateClassCode(6);
    const title = String(titleInput || '').trim() || `Kelas ${code}`;
    const currentPack =
      typeof this.getActivePackFn === 'function' ? structuredClone(this.getActivePackFn()) : null;

    const newRoom = {
      code,
      title,
      status: 'lobby',
      pack: currentPack,
      members: [],
      submissions: []
    };
    this.state.classes[code] = newRoom;
    this.saveState();

    if (isSupabaseConfigured()) {
      try {
        await sbRequest('classes', {
          method: 'POST',
          body: { code, title, status: 'lobby', pack: currentPack }
        });
      } catch (err) {
        console.error('Gagal membuat kelas di Supabase:', err);
        alert('Kelas tersimpan lokal, namun gagal tersimpan ke server Supabase. Cek Console (F12).');
      }
    }
    return newRoom;
  }

  async fetchJoinedMembers(code) {
    if (!isSupabaseConfigured() || !code) {
      return this.state.classes[code]?.members || [];
    }
    try {
      const rows = await sbRequest(
        `class_members?class_code=eq.${encodeURIComponent(code)}&order=joined_at.desc`
      );
      const mapped = (rows || []).map((r) => ({
        name: r.student_name,
        absen: r.absen || '-',
        progressStatus: r.progress_status || 'joined',
        joinedAt: new Date(r.joined_at).toLocaleTimeString('id-ID')
      }));
      if (this.state.classes[code]) {
        this.state.classes[code].members = mapped;
        this.saveState();
      }
      return mapped;
    } catch (err) {
      console.warn('Gagal memuat daftar siswa bergabung:', err);
      return this.state.classes[code]?.members || [];
    }
  }

  renderJoinedStudents(code) {
    const listEl = document.getElementById('joined-students-list');
    const countEl = document.getElementById('joined-student-count');
    if (!listEl) return;

    const members = this.state.classes[code]?.members || [];
    if (countEl) countEl.textContent = String(members.length);

    if (!members.length) {
      listEl.innerHTML = `<span style="font-size:12px; color:#94a3b8;">Belum ada siswa yang masuk ke kode kelas ini.</span>`;
      return;
    }

    const statusMeta = {
      joined: { icon: '⏳', label: 'Menunggu', cls: '' },
      playing: { icon: '🎮', label: 'Bermain', cls: 'status-playing' },
      done: { icon: '✅', label: 'Selesai', cls: 'status-done' }
    };

    listEl.innerHTML = members
      .map((m) => {
        const meta = statusMeta[m.progressStatus] || statusMeta.joined;
        return `<span class="student-chip ${meta.cls}">${meta.icon} #${this.escapeHtml(m.absen)} • ${this.escapeHtml(m.name)} <small>(${meta.label})</small></span>`;
      })
      .join('');
  }

  async fetchClassInfoAndSubmissions(code) {
    if (!isSupabaseConfigured() || !code) {
      return this.state.classes[code]?.submissions || [];
    }

    const classRows = await sbRequest(`classes?code=eq.${encodeURIComponent(code)}&select=*`);
    if (classRows && classRows[0] && this.state.classes[code]) {
      this.state.classes[code].status = classRows[0].status || 'live';
      this.state.classes[code].title = classRows[0].title || this.state.classes[code].title;
    }

    const rows = await sbRequest(
      `submissions?class_code=eq.${encodeURIComponent(code)}&order=submitted_at.desc`
    );
    const mapped = (rows || []).map((r) => ({
      id: r.id,
      classCode: r.class_code,
      studentName: r.student_name,
      absen: r.absen,
      mapelName: r.mapel_name,
      score: r.score,
      total: r.total,
      percentage: r.percentage,
      xp: r.xp,
      coins: r.coins,
      submittedAt: new Date(r.submitted_at).toLocaleString('id-ID')
    }));

    if (this.state.classes[code]) {
      this.state.classes[code].submissions = mapped;
      this.saveState();
    }
    this.updateHeaderBadge();
    this.syncSessionLockBanner();
    return mapped;
  }

  async openReportModal(preferredCode = '') {
    const modal = document.getElementById('report-modal');
    if (!modal) return;

    const selectEl = document.getElementById('report-class-select');
    const codes = Object.keys(this.state.classes);
    selectEl.innerHTML = '';

    codes.forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = `${c} — ${this.state.classes[c].title}`;
      selectEl.appendChild(opt);
    });

    const activeCode =
      preferredCode && this.state.classes[preferredCode]
        ? preferredCode
        : this.state.activeStudent?.classCode && this.state.classes[this.state.activeStudent.classCode]
          ? this.state.activeStudent.classCode
          : codes[0];

    modal.classList.remove('hidden');

    if (activeCode) {
      selectEl.value = activeCode;
      this.renderSessionStatusBadge(activeCode);
      this.renderJoinedStudents(activeCode);
      this.renderReportTable(activeCode);
      this.renderLeaderboard(activeCode);
      try {
        await this.refreshTeacherMonitor(activeCode);
      } catch (err) {
        console.warn('Gagal memuat data cloud, menampilkan data lokal:', err);
      }
    }
  }

  async refreshTeacherMonitor(code) {
    await Promise.all([
      this.fetchClassInfoAndSubmissions(code),
      this.fetchJoinedMembers(code)
    ]);
    this.renderSessionStatusBadge(code);
    this.renderJoinedStudents(code);
    this.renderReportTable(code);
    this.renderLeaderboard(code);
  }

  renderReportTable(code) {
    const room = this.state.classes[code];
    const tbody = document.getElementById('report-table-body');
    const summaryEl = document.getElementById('report-summary');
    const linkPreviewEl = document.getElementById('report-class-link');
    if (!room || !tbody) return;

    if (linkPreviewEl) {
      linkPreviewEl.value = `${window.location.origin}${window.location.pathname}#k=${room.code}`;
    }

    const subs = room.submissions || [];
    const uniqueStudents = new Set(subs.map((s) => `${s.absen || '-'}__${s.studentName}`)).size;
    const avg = subs.length
      ? Math.round(subs.reduce((acc, item) => acc + item.percentage, 0) / subs.length)
      : 0;

    if (summaryEl) {
      summaryEl.textContent = `Murid terpantau: ${uniqueStudents} • Total hasil masuk: ${subs.length} • Rata-rata nilai: ${avg}%`;
    }

    if (subs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:16px; color:#94a3b8;">Belum ada nilai masuk di kelas ${room.code}.</td></tr>`;
      return;
    }

    tbody.innerHTML = subs
      .map(
        (s) => `
      <tr>
        <td>#${this.escapeHtml(s.absen)}</td>
        <td><strong>${this.escapeHtml(s.studentName)}</strong></td>
        <td>${this.escapeHtml(s.mapelName)}</td>
        <td>${s.score}/${s.total}</td>
        <td><span class="score-pill ${s.percentage >= 75 ? 'pass' : 'warn'}">${s.percentage}%</span></td>
        <td>${this.escapeHtml(s.submittedAt)}</td>
      </tr>
    `
      )
      .join('');
  }

  renderLeaderboard(code) {
    const listEl = document.getElementById('leaderboard-list');
    if (!listEl) return;
    const subs = this.state.classes[code]?.submissions || [];

    const map = new Map();
    for (const s of subs) {
      const key = `${s.absen || '-'}__${s.studentName}`;
      const curr = map.get(key) || { name: s.studentName, xp: 0, score: 0, total: 0, runs: 0 };
      curr.xp += Number(s.xp) || 0;
      curr.score += Number(s.score) || 0;
      curr.total += Math.max(1, Number(s.total) || 1);
      curr.runs += 1;
      map.set(key, curr);
    }

    const ranked = Array.from(map.values())
      .map((r) => ({ ...r, pct: Math.round((r.score / r.total) * 100) }))
      .sort((a, b) => b.xp - a.xp || b.pct - a.pct)
      .slice(0, 8);

    if (!ranked.length) {
      listEl.innerHTML = `<li class="lb-item" style="color:#94a3b8;">Belum ada skor murid.</li>`;
      return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    listEl.innerHTML = ranked
      .map(
        (r, idx) => `
      <li class="lb-item ${idx === 0 ? 'top-1' : ''}">
        <span>${medals[idx] || `#${idx + 1}`} <strong>${this.escapeHtml(r.name)}</strong> <small>(${r.runs}x)</small></span>
        <span><strong>${r.xp} XP</strong> (${r.pct}%)</span>
      </li>
    `
      )
      .join('');
  }

  exportCsv(code) {
    const room = this.state.classes[code];
    if (!room) return;
    const headers = ['Kode Kelas', 'No Absen', 'Nama Murid', 'Mapel', 'Benar', 'Total', 'Nilai (%)', 'XP', 'Koin', 'Waktu'];
    const rows = (room.submissions || []).map((s) => [
      room.code, s.absen, s.studentName, s.mapelName, s.score, s.total, s.percentage, s.xp, s.coins, s.submittedAt
    ]);
    const csv =
      '\uFEFF' +
      [headers, ...rows].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-nilai-${room.code}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  subscribeRealtime() {
    const badge = document.getElementById('realtime-status');

    window.addEventListener('storage', (e) => {
      if (e.key === CLASSROOM_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed.classes) this.state.classes = parsed.classes;
          this.updateHeaderBadge();
          this.syncSessionLockBanner();
          const code = document.getElementById('report-class-select')?.value;
          if (code && !document.getElementById('report-modal')?.classList.contains('hidden')) {
            this.renderSessionStatusBadge(code);
            this.renderJoinedStudents(code);
            this.renderReportTable(code);
            this.renderLeaderboard(code);
          }
        } catch (_) {}
      }
    });

    if (!isSupabaseConfigured()) {
      if (badge) badge.textContent = 'Lokal / Sinkron Tab';
      return;
    }

    const wsUrl =
      SUPABASE_CONFIG.url.replace(/^https?:\/\//, 'wss://') +
      `/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_CONFIG.anonKey)}&vsn=1.0.0`;
    const ws = new WebSocket(wsUrl);
    let hb = null;

    ws.onopen = () => {
      if (badge) {
        badge.textContent = '● Live Real-Time';
        badge.classList.add('live');
      }
      ws.send(
        JSON.stringify({
          topic: 'realtime:public:submissions',
          event: 'phx_join',
          payload: { config: { postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'submissions' }] } },
          ref: '1'
        })
      );
      ws.send(
        JSON.stringify({
          topic: 'realtime:public:classes',
          event: 'phx_join',
          payload: { config: { postgres_changes: [{ event: 'UPDATE', schema: 'public', table: 'classes' }] } },
          ref: '2'
        })
      );
      ws.send(
        JSON.stringify({
          topic: 'realtime:public:class_members',
          event: 'phx_join',
          payload: { config: { postgres_changes: [{ event: '*', schema: 'public', table: 'class_members' }] } },
          ref: '3'
        })
      );
      hb = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'hb' }));
        }
      }, 25000);
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data);
        const evType = msg?.payload?.data?.type;
        const table = msg?.payload?.data?.table;
        const rec = msg?.payload?.data?.record;
        const targetCode = rec?.class_code || rec?.code;

        if (!targetCode) return;

        if (evType === 'UPDATE' && table === 'classes' && this.state.classes[targetCode]) {
          this.state.classes[targetCode].status = rec.status || 'live';
          this.saveState();
          this.updateHeaderBadge();
          this.syncSessionLockBanner();
          if (this.state.activeStudent?.classCode === targetCode && rec.status === 'live') {
            sound.sfxStartGame();
          }
        }

        if ((evType === 'INSERT' || evType === 'UPDATE') && table === 'class_members') {
          await this.fetchJoinedMembers(targetCode);
        }

        if (evType === 'INSERT' && table === 'submissions') {
          await this.fetchClassInfoAndSubmissions(targetCode);
        }

        const selectedCode = document.getElementById('report-class-select')?.value;
        if (selectedCode === targetCode && !document.getElementById('report-modal')?.classList.contains('hidden')) {
          this.renderSessionStatusBadge(selectedCode);
          this.renderJoinedStudents(selectedCode);
          this.renderReportTable(selectedCode);
          this.renderLeaderboard(selectedCode);
        }
      } catch (_) {}
    };

    ws.onclose = () => {
      clearInterval(hb);
      if (badge) {
        badge.textContent = 'Terputus';
        badge.classList.remove('live');
      }
    };
  }

  escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  bindEvents() {
    document.getElementById('btn-open-join-class')?.addEventListener('click', () => this.openJoinModal());
    document.getElementById('btn-close-join-class')?.addEventListener('click', () =>
      document.getElementById('join-class-modal')?.classList.add('hidden')
    );
    document.getElementById('form-join-class')?.addEventListener('submit', (e) => {
      e.preventDefault();
      this.joinClassAsync(
        document.getElementById('input-class-code').value,
        document.getElementById('input-student-name').value,
        document.getElementById('input-student-absen').value
      );
    });
    document.getElementById('btn-leave-class')?.addEventListener('click', () => this.leaveClass());

    document.getElementById('btn-open-report')?.addEventListener('click', () => {
      if (typeof this.verifyPinFn === 'function' && !this.verifyPinFn()) return;
      this.openReportModal();
    });
    document.getElementById('btn-close-report')?.addEventListener('click', () =>
      document.getElementById('report-modal')?.classList.add('hidden')
    );
    document.getElementById('report-class-select')?.addEventListener('change', async (e) => {
      await this.refreshTeacherMonitor(e.target.value);
    });
    document.getElementById('btn-start-session')?.addEventListener('click', async () => {
      const code = document.getElementById('report-class-select')?.value;
      if (code) await this.setClassStatusAsync(code, 'live');
    });
    document.getElementById('btn-hold-session')?.addEventListener('click', async () => {
      const code = document.getElementById('report-class-select')?.value;
      if (code) await this.setClassStatusAsync(code, 'lobby');
    });
    document.getElementById('btn-stop-session')?.addEventListener('click', async () => {
      const code = document.getElementById('report-class-select')?.value;
      if (code) await this.stopAndRecapSessionAsync(code);
    });
    document.getElementById('btn-sync-pack-to-class')?.addEventListener('click', async () => {
      const code = document.getElementById('report-class-select')?.value;
      if (code) await this.updateClassPackAsync(code);
    });
    document.getElementById('btn-clear-session')?.addEventListener('click', async () => {
      const code = document.getElementById('report-class-select')?.value;
      if (code) await this.clearSessionDataAsync(code);
    });
    document.getElementById('btn-delete-class')?.addEventListener('click', async () => {
      const code = document.getElementById('report-class-select')?.value;
      if (code) await this.deleteClassAsync(code);
    });
    document.getElementById('btn-create-class')?.addEventListener('click', async () => {
      const input = document.getElementById('new-class-title');
      const created = await this.createNewClassAsync(input?.value);
      if (input) input.value = '';
      await this.openReportModal(created.code);
    });
    document.getElementById('btn-copy-class-link')?.addEventListener('click', async () => {
      const linkInput = document.getElementById('report-class-link');
      if (linkInput) {
        await navigator.clipboard.writeText(linkInput.value);
        alert('Link kode kelas disalin!');
      }
    });
    document.getElementById('btn-export-csv')?.addEventListener('click', () => {
      const code = document.getElementById('report-class-select')?.value;
      if (code) this.exportCsv(code);
    });
  }
}