import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusChip } from '../../components/StatusChip';
import { ConfirmModal } from '../../components/ConfirmModal';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import { StudentRosterEntry } from '../../types';
import { dataService } from '../../services/dataService';

const STANDARD_FACULTIES = [
  'Faculty of Computing',
  'Faculty of Management',
  'Faculty of Engineering',
  'Faculty of Science',
  'Faculty of Humanities & Social Sciences',
];

const SAMPLE_CSV = [
  'student_id,full_name,email,faculty,status',
  'UG/2026/CS/0412,Kavindi Perera,kavindi.p@lnbti.lk,Faculty of Computing,Verified',
  'UG/2026/ENG/0310,Dinithi Wijesinghe,dinithi.w@lnbti.lk,Faculty of Engineering,Verified',
  'UG/2026/MG/0198,Tharindu Silva,tharindu.s@lnbti.lk,Faculty of Management,Pending Review',
].join('\n');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ParsedCsvResult {
  valid: Array<Omit<StudentRosterEntry, 'id'>>;
  duplicates: number;
  invalid: number;
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function parseStatus(raw?: string): StudentRosterEntry['status'] {
  const normalized = (raw || '').trim().toLowerCase();
  if (normalized === 'pending' || normalized === 'pending review') return 'Pending Review';
  if (normalized === 'suspended') return 'Suspended';
  return 'Verified';
}

function parseCsvLines(
  text: string,
  existingIds: Set<string>,
  existingEmails: Set<string>
): ParsedCsvResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const valid: Array<Omit<StudentRosterEntry, 'id'>> = [];
  const seenIds = new Set(existingIds);
  const seenEmails = new Set(existingEmails);
  let duplicates = 0;
  let invalid = 0;

  for (const line of lines) {
    const parts = line.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
    // Skip header row automatically
    if (
      parts[0]?.toLowerCase() === 'student_id' ||
      parts[0]?.toLowerCase() === 'student id'
    ) {
      continue;
    }

    const [student_id, full_name, email, faculty, rawStatus] = parts;
    if (!student_id || !full_name || !email || !EMAIL_RE.test(email)) {
      invalid += 1;
      continue;
    }

    const idKey = student_id.toLowerCase();
    const emailKey = email.toLowerCase();
    if (seenIds.has(idKey) || seenEmails.has(emailKey)) {
      duplicates += 1;
      continue;
    }

    seenIds.add(idKey);
    seenEmails.add(emailKey);
    valid.push({
      student_id,
      full_name,
      email,
      faculty: faculty || 'Faculty of Computing',
      status: parseStatus(rawStatus),
    });
  }

  return { valid, duplicates, invalid };
}

export const StudentRoster: React.FC = () => {
  const [roster, setRoster] = useState<StudentRosterEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | StudentRosterEntry['status']>('All');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Add / Edit Student Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<StudentRosterEntry | null>(null);
  const [formStudentId, setFormStudentId] = useState('');
  const [formFullName, setFormFullName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formFaculty, setFormFaculty] = useState(STANDARD_FACULTIES[0]);
  const [formCustomFaculty, setFormCustomFaculty] = useState('');
  const [formStatus, setFormStatus] = useState<StudentRosterEntry['status']>('Verified');
  const [formError, setFormError] = useState('');

  // Batch CSV Import Modal state
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Confirm modals
  const [suspendTarget, setSuspendTarget] = useState<StudentRosterEntry | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<StudentRosterEntry[] | null>(null);

  const loadRoster = async () => {
    try {
      const list = await dataService.getStudentRoster();
      setRoster(list);
      setSelectedIds((prev) => {
        const validIds = new Set(list.map((r) => r.id));
        const next = new Set<string>();
        prev.forEach((id) => {
          if (validIds.has(id)) next.add(id);
        });
        return next;
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoster();
    return dataService.subscribe(() => {
      loadRoster();
    }, ['admin']);
  }, []);

  useEffect(() => {
    if (!editorOpen && !importOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditorOpen(false);
        setImportOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorOpen, importOpen]);

  const counts = useMemo(() => {
    const verified = roster.filter((r) => r.status === 'Verified').length;
    const pending = roster.filter((r) => r.status === 'Pending Review').length;
    const suspended = roster.filter((r) => r.status === 'Suspended').length;
    return { total: roster.length, verified, pending, suspended };
  }, [roster]);

  const facultyOptions = useMemo(() => {
    const set = new Set<string>(STANDARD_FACULTIES);
    roster.forEach((r) => {
      if (r.faculty) set.add(r.faculty);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [roster]);

  const filteredRoster = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return roster.filter((entry) => {
      const matchSearch =
        !q ||
        entry.student_id.toLowerCase().includes(q) ||
        entry.full_name.toLowerCase().includes(q) ||
        entry.email.toLowerCase().includes(q) ||
        entry.faculty.toLowerCase().includes(q);
      const matchFaculty = facultyFilter === 'All' || entry.faculty === facultyFilter;
      const matchStatus = statusFilter === 'All' || entry.status === statusFilter;
      return matchSearch && matchFaculty && matchStatus;
    });
  }, [roster, searchTerm, facultyFilter, statusFilter]);

  const existingIdSet = useMemo(
    () => new Set(roster.map((r) => r.student_id.toLowerCase())),
    [roster]
  );
  const existingEmailSet = useMemo(
    () => new Set(roster.map((r) => r.email.toLowerCase())),
    [roster]
  );

  const parsedCsv = useMemo(
    () => parseCsvLines(csvText, existingIdSet, existingEmailSet),
    [csvText, existingIdSet, existingEmailSet]
  );

  const allFilteredSelected =
    filteredRoster.length > 0 && filteredRoster.every((r) => selectedIds.has(r.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredRoster.forEach((r) => next.delete(r.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filteredRoster.forEach((r) => next.add(r.id));
        return next;
      });
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddModal = () => {
    setEditingEntry(null);
    setFormStudentId('');
    setFormFullName('');
    setFormEmail('');
    setFormFaculty(STANDARD_FACULTIES[0]);
    setFormCustomFaculty('');
    setFormStatus('Verified');
    setFormError('');
    setEditorOpen(true);
  };

  const openEditModal = (entry: StudentRosterEntry) => {
    setEditingEntry(entry);
    setFormStudentId(entry.student_id);
    setFormFullName(entry.full_name);
    setFormEmail(entry.email);
    if (facultyOptions.includes(entry.faculty)) {
      setFormFaculty(entry.faculty);
      setFormCustomFaculty('');
    } else {
      setFormFaculty('Other');
      setFormCustomFaculty(entry.faculty);
    }
    setFormStatus(entry.status);
    setFormError('');
    setEditorOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const student_id = formStudentId.trim();
    const full_name = formFullName.trim();
    const email = formEmail.trim().toLowerCase();
    const faculty = (formFaculty === 'Other' ? formCustomFaculty : formFaculty).trim();

    if (!student_id || !full_name || !email || !faculty) {
      setFormError('Please fill in all required fields.');
      return;
    }
    if (!EMAIL_RE.test(email)) {
      setFormError('Please enter a valid university email address.');
      return;
    }

    const duplicateId = roster.some(
      (r) => r.id !== editingEntry?.id && r.student_id.toLowerCase() === student_id.toLowerCase()
    );
    if (duplicateId) {
      setFormError(`Student ID "${student_id}" already exists in the roster.`);
      return;
    }

    const duplicateEmail = roster.some(
      (r) => r.id !== editingEntry?.id && r.email.toLowerCase() === email
    );
    if (duplicateEmail) {
      setFormError(`Email "${email}" is already assigned to another student.`);
      return;
    }

    setBusy(true);
    try {
      if (editingEntry) {
        const res = await dataService.updateRosterEntry(editingEntry.id, {
          student_id,
          full_name,
          email,
          faculty,
          status: formStatus,
        });
        if (!res.ok) {
          setFormError(res.error || 'Failed to update student record.');
          return;
        }
        setFeedback({ tone: 'success', text: `Updated roster record for ${full_name} (${student_id}).` });
      } else {
        const res = await dataService.addRosterEntry({
          student_id,
          full_name,
          email,
          faculty,
          status: formStatus,
        });
        if (res.error) {
          setFormError(res.error);
          return;
        }
        setFeedback({ tone: 'success', text: `Added ${full_name} (${student_id}) to the verified student roster.` });
      }
      setEditorOpen(false);
      await loadRoster();
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedCsv.valid.length === 0) return;

    setBusy(true);
    try {
      const added = await dataService.addRosterEntries(parsedCsv.valid);
      if (added > 0) {
        const skippedNote =
          parsedCsv.duplicates > 0 ? ` (${parsedCsv.duplicates} duplicate rows skipped)` : '';
        setFeedback({
          tone: 'success',
          text: `Imported ${added} student ${added === 1 ? 'record' : 'records'} into the roster${skippedNote}.`,
        });
        setImportOpen(false);
        await loadRoster();
      } else {
        setFeedback({
          tone: 'error',
          text: 'Could not import roster entries. Verify database permissions and unique IDs.',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([`${SAMPLE_CSV}\n`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lnbti-student-roster-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const header = 'student_id,full_name,email,faculty,status';
    const rows = filteredRoster.map((r) =>
      [r.student_id, r.full_name, r.email, r.faculty, r.status].map(escapeCsvCell).join(',')
    );
    const csv = [header, ...rows].join('\n');
    const dateSlug = new Date().toISOString().slice(0, 10);
    const blob = new Blob([`${csv}\n`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lnbti-student-roster-${dateSlug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({
      tone: 'success',
      text: `Exported ${filteredRoster.length} student ${filteredRoster.length === 1 ? 'record' : 'records'} to CSV.`,
    });
  };

  const handleQuickVerify = async (entry: StudentRosterEntry) => {
    setBusy(true);
    try {
      const res = await dataService.updateRosterEntry(entry.id, {
        student_id: entry.student_id,
        status: 'Verified',
      });
      if (res.ok) {
        setFeedback({
          tone: 'success',
          text: `${entry.full_name} (${entry.student_id}) is now Verified.`,
        });
        await loadRoster();
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmSuspend = async () => {
    if (!suspendTarget) return;
    setBusy(true);
    try {
      const res = await dataService.updateRosterEntry(suspendTarget.id, {
        student_id: suspendTarget.student_id,
        status: 'Suspended',
      });
      if (res.ok) {
        setFeedback({
          tone: 'success',
          text: `Suspended institutional eligibility for ${suspendTarget.full_name} (${suspendTarget.student_id}).`,
        });
        await loadRoster();
      }
    } finally {
      setSuspendTarget(null);
      setBusy(false);
    }
  };

  const handleBulkStatus = async (status: StudentRosterEntry['status']) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBusy(true);
    try {
      const count = await dataService.bulkUpdateRosterStatus(ids, status);
      if (count > 0) {
        setFeedback({
          tone: 'success',
          text: `Updated ${count} selected ${count === 1 ? 'student' : 'students'} to ${status}.`,
        });
        setSelectedIds(new Set());
        await loadRoster();
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargets || deleteTargets.length === 0) return;
    setBusy(true);
    try {
      const count = await dataService.deleteRosterEntries(deleteTargets.map((t) => t.id));
      if (count > 0) {
        setFeedback({
          tone: 'success',
          text: `Removed ${count} student ${count === 1 ? 'record' : 'records'} from the roster.`,
        });
        setSelectedIds(new Set());
        await loadRoster();
      }
    } finally {
      setDeleteTargets(null);
      setBusy(false);
    }
  };

  const hasActiveFilters = searchTerm.trim() !== '' || facultyFilter !== 'All' || statusFilter !== 'All';

  return (
    <AdminLayout>
      <main className="p-lg md:p-xl max-w-7xl w-full mx-auto flex flex-col gap-xl">
        {/* Editorial Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-md pb-md border-b border-light-outline-variant">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface font-semibold m-0">
              Student Roster
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant m-0">
              Manage verified LNBTI student eligibility records, batch CSV imports, and account standing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-sm">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredRoster.length === 0}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md font-semibold cursor-pointer hover:bg-light-surface-container-low disabled:opacity-50 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-label-md font-semibold cursor-pointer hover:bg-light-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">upload_file</span>
              <span>Import CSV</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer hover:bg-light-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
              <span>Add Student</span>
            </button>
          </div>
        </header>

        {feedback && (
          <div
            role="status"
            className={`p-md rounded border flex items-center justify-between gap-md font-body text-body-md ${
              feedback.tone === 'error'
                ? 'bg-light-error-container/40 border-light-error text-light-on-error-container'
                : 'bg-success-container/30 border-success text-on-success-container'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="bg-transparent border-0 text-current cursor-pointer p-0 flex items-center"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>
        )}

        {/* Compact Segmented Summary Strip (clickable filters) */}
        <section
          aria-label="Roster summary"
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-light-outline-variant overflow-hidden"
        >
          {[
            { key: 'All' as const, label: 'Total students', count: counts.total, meta: 'Registry' },
            { key: 'Verified' as const, label: 'Verified', count: counts.verified, meta: 'Eligible' },
            { key: 'Pending Review' as const, label: 'Pending review', count: counts.pending, meta: 'Needs check' },
            { key: 'Suspended' as const, label: 'Suspended', count: counts.suspended, meta: 'Restricted' },
          ].map((stat) => {
            const active = statusFilter === stat.key;
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() => setStatusFilter(stat.key)}
                className={`px-lg py-md flex items-center justify-between gap-sm text-left border-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-light-surface-container-low'
                    : 'bg-transparent hover:bg-light-surface-container-low/60'
                }`}
              >
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-light-on-surface-variant">{stat.label}</span>
                  <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                    {stat.count}
                  </span>
                </div>
                <span
                  className={`font-label text-label-xs ${
                    active ? 'text-light-primary font-semibold' : 'text-light-on-surface-variant'
                  }`}
                >
                  {stat.meta}
                </span>
              </button>
            );
          })}
        </section>

        {/* Search & Multi-Facet Filter Bar */}
        <div className="flex flex-col lg:flex-row gap-md items-stretch lg:items-center justify-between">
          <div className="flex flex-col sm:flex-row gap-sm flex-1">
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by Student ID, name, or university email..."
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest sm:w-80 font-body text-body-md"
            />
            <select
              aria-label="Filter by faculty"
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
            >
              <option value="All">All Faculties</option>
              {facultyOptions.map((fac) => (
                <option key={fac} value={fac}>
                  {fac}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-xs">
            {(['All', 'Verified', 'Pending Review', 'Suspended'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-md py-xs rounded-full font-label text-label-md border cursor-pointer transition-colors ${
                  statusFilter === status
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant hover:border-light-outline'
                }`}
              >
                {status}
              </button>
            ))}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setFacultyFilter('All');
                  setStatusFilter('All');
                }}
                className="px-sm py-xs font-label text-label-sm text-light-primary bg-transparent border-0 cursor-pointer hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Contextual Bulk Action Bar */}
        {selectedIds.size > 0 && (
          <div className="px-lg py-sm rounded-md bg-light-surface-container-low border border-light-outline-variant flex flex-wrap items-center justify-between gap-sm">
            <span className="font-label text-label-md text-light-on-surface font-semibold tabular-nums">
              {selectedIds.size} {selectedIds.size === 1 ? 'student' : 'students'} selected
            </span>
            <div className="flex flex-wrap items-center gap-xs">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkStatus('Verified')}
                className="px-md py-xs rounded bg-success-container text-on-success-container font-label text-label-sm font-semibold border-0 cursor-pointer disabled:opacity-50"
              >
                Verify Selected
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleBulkStatus('Suspended')}
                className="px-md py-xs rounded bg-warning-container text-on-warning-container font-label text-label-sm font-semibold border-0 cursor-pointer disabled:opacity-50"
              >
                Suspend Selected
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  const targets = roster.filter((r) => selectedIds.has(r.id));
                  setDeleteTargets(targets);
                }}
                className="px-md py-xs rounded bg-light-error-container text-light-on-error-container font-label text-label-sm font-semibold border-0 cursor-pointer disabled:opacity-50"
              >
                Remove Selected
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-sm py-xs bg-transparent border-0 text-light-on-surface-variant font-label text-label-sm cursor-pointer hover:underline"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Roster Data Table */}
        {loading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : filteredRoster.length === 0 ? (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-xl text-center flex flex-col items-center gap-sm">
            <span className="material-symbols-outlined text-[36px] text-light-on-surface-variant">school</span>
            <h2 className="font-title text-title-lg text-light-on-surface font-semibold m-0">
              {roster.length === 0 ? 'No students in roster yet' : 'No matching student records'}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant m-0 max-w-md">
              {roster.length === 0
                ? 'Add individual students or import a CSV spreadsheet from the registrar to establish institutional eligibility.'
                : 'Try adjusting your search query, faculty filter, or status filter.'}
            </p>
            {roster.length === 0 && (
              <div className="flex items-center gap-sm mt-xs">
                <button
                  type="button"
                  onClick={openAddModal}
                  className="px-md py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer"
                >
                  Add Student
                </button>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="px-md py-sm rounded bg-light-surface-container border border-light-outline-variant text-light-on-surface font-label text-label-md font-semibold cursor-pointer"
                >
                  Import CSV
                </button>
              </div>
            )}
          </section>
        ) : (
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-light-outline-variant bg-light-surface-container-low/60 text-light-on-surface-variant font-label text-label-sm">
                  <th className="px-md py-sm w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all visible students"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 rounded text-light-primary cursor-pointer"
                    />
                  </th>
                  <th className="px-md py-sm">Student ID</th>
                  <th className="px-md py-sm">Name &amp; Email</th>
                  <th className="px-md py-sm">Faculty</th>
                  <th className="px-md py-sm">Status</th>
                  <th className="px-md py-sm text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredRoster.map((st) => {
                  const isSelected = selectedIds.has(st.id);
                  return (
                    <tr
                      key={st.id}
                      className={isSelected ? 'bg-light-surface-container-low/50' : 'hover:bg-light-surface-container-low/30'}
                    >
                      <td className="px-md py-sm">
                        <input
                          type="checkbox"
                          aria-label={`Select ${st.full_name}`}
                          checked={isSelected}
                          onChange={() => toggleSelectRow(st.id)}
                          className="w-4 h-4 rounded text-light-primary cursor-pointer"
                        />
                      </td>
                      <td className="px-md py-sm font-mono text-mono-sm text-light-primary whitespace-nowrap">
                        {st.student_id}
                      </td>
                      <td className="px-md py-sm">
                        <div className="font-title text-title-sm text-light-on-surface font-semibold">
                          {st.full_name}
                        </div>
                        <div className="font-label text-label-sm text-light-on-surface-variant">
                          {st.email}
                        </div>
                      </td>
                      <td className="px-md py-sm font-body text-body-sm text-light-on-surface">
                        {st.faculty}
                      </td>
                      <td className="px-md py-sm">
                        <StatusChip label={st.status} status={st.status} />
                      </td>
                      <td className="px-md py-sm">
                        <div className="flex items-center justify-end gap-xs flex-wrap">
                          {st.status !== 'Verified' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleQuickVerify(st)}
                              className="px-sm py-1 rounded bg-success-container text-on-success-container font-label text-label-sm font-semibold border-0 cursor-pointer disabled:opacity-50"
                            >
                              {st.status === 'Suspended' ? 'Reactivate' : 'Verify'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setSuspendTarget(st)}
                              className="px-sm py-1 rounded border border-light-outline-variant bg-transparent text-light-on-surface-variant hover:text-light-on-surface font-label text-label-sm font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Suspend
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(st)}
                            className="px-sm py-1 rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-sm font-semibold cursor-pointer hover:bg-light-surface-container-low"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setDeleteTargets([st])}
                            className="px-sm py-1 rounded bg-light-error-container/70 text-light-on-error-container font-label text-label-sm font-semibold border-0 cursor-pointer hover:bg-light-error-container disabled:opacity-50"
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="px-md py-sm border-t border-light-outline-variant bg-light-surface-container-low/40 flex items-center justify-between font-label text-label-sm text-light-on-surface-variant">
              <span className="tabular-nums">
                Showing {filteredRoster.length} of {roster.length} student records
              </span>
              <span>LNBTI Institutional Eligibility Registry</span>
            </div>
          </section>
        )}
      </main>

      {/* Add / Edit Student Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-md"
          onClick={() => setEditorOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="roster-editor-title"
        >
          <form
            onSubmit={handleSaveStudent}
            onClick={(e) => e.stopPropagation()}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg max-w-lg w-full p-lg sm:p-xl shadow-xl flex flex-col gap-md"
          >
            <div className="flex items-start justify-between gap-sm">
              <div>
                <h2 id="roster-editor-title" className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                  {editingEntry ? 'Edit Student Record' : 'Add Student to Roster'}
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant m-0 mt-0.5">
                  {editingEntry
                    ? 'Update identity, faculty placement, or verification status.'
                    : 'Register an LNBTI student for campus event and club eligibility.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close modal"
                className="bg-transparent border-0 text-light-on-surface-variant cursor-pointer p-1"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {formError && (
              <div className="p-sm rounded bg-light-error-container/50 border border-light-error text-light-on-error-container font-label text-label-sm">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Student ID</span>
                <input
                  type="text"
                  required
                  value={formStudentId}
                  onChange={(e) => setFormStudentId(e.target.value)}
                  placeholder="UG/2026/CS/0412"
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-mono text-body-sm"
                />
              </label>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Eligibility Status</span>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value as StudentRosterEntry['status'])}
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
                >
                  <option value="Verified">Verified</option>
                  <option value="Pending Review">Pending Review</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md font-semibold">Full Name</span>
              <input
                type="text"
                required
                value={formFullName}
                onChange={(e) => setFormFullName(e.target.value)}
                placeholder="Kavindi Perera"
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              />
            </label>

            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md font-semibold">University Email</span>
              <input
                type="email"
                required
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="kavindi.p@lnbti.lk"
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              />
            </label>

            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-md font-semibold">Faculty</span>
              <select
                value={formFaculty}
                onChange={(e) => setFormFaculty(e.target.value)}
                className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
              >
                {facultyOptions.map((fac) => (
                  <option key={fac} value={fac}>
                    {fac}
                  </option>
                ))}
                <option value="Other">Other faculty...</option>
              </select>
            </label>

            {formFaculty === 'Other' && (
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-md font-semibold">Custom Faculty Name</span>
                <input
                  type="text"
                  required
                  value={formCustomFaculty}
                  onChange={(e) => setFormCustomFaculty(e.target.value)}
                  placeholder="Faculty of Applied Sciences"
                  className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-body text-body-md"
                />
              </label>
            )}

            <div className="flex items-center justify-end gap-sm pt-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-md py-sm rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-md font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-lg py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving...' : editingEntry ? 'Save Changes' : 'Add Student'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Batch CSV Import Modal */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-md"
          onClick={() => setImportOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="roster-import-title"
        >
          <form
            onSubmit={handleImportCsv}
            onClick={(e) => e.stopPropagation()}
            className="bg-light-surface-container-lowest border border-light-outline-variant rounded-lg max-w-2xl w-full p-lg sm:p-xl shadow-xl flex flex-col gap-md"
          >
            <div className="flex items-start justify-between gap-sm">
              <div>
                <h2 id="roster-import-title" className="font-headline text-headline-sm text-light-on-surface font-semibold m-0">
                  Batch Import Student Roster (CSV)
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant m-0 mt-0.5">
                  Upload a registrar CSV file or paste rows in format{' '}
                  <code className="font-mono text-mono-xs">student_id,full_name,email,faculty[,status]</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                aria-label="Close modal"
                className="bg-transparent border-0 text-light-on-surface-variant cursor-pointer p-1"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-sm">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv,.txt"
                onChange={handleCsvFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-xs px-md py-xs rounded bg-light-surface-container border border-light-outline-variant text-light-on-surface font-label text-label-sm font-semibold cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">folder_open</span>
                Choose .csv File
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-xs px-md py-xs rounded bg-transparent border border-light-outline-variant text-light-on-surface-variant font-label text-label-sm font-semibold cursor-pointer hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
                Download Template
              </button>
            </div>

            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="UG/2026/CS/0412,Kavindi Perera,kavindi.p@lnbti.lk,Faculty of Computing,Verified"
              className="px-md py-sm rounded border border-light-outline bg-light-surface-container-lowest font-mono text-mono-xs resize-y"
            />

            {/* Live Import Validation Summary */}
            <div className="p-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-wrap items-center justify-between gap-sm font-label text-label-sm">
              <div className="flex flex-wrap items-center gap-md">
                <span className="text-on-success-container font-semibold tabular-nums">
                  {parsedCsv.valid.length} ready to import
                </span>
                {parsedCsv.duplicates > 0 && (
                  <span className="text-on-warning-container tabular-nums">
                    {parsedCsv.duplicates} duplicate(s) skipped
                  </span>
                )}
                {parsedCsv.invalid > 0 && (
                  <span className="text-light-on-error-container tabular-nums">
                    {parsedCsv.invalid} malformed row(s)
                  </span>
                )}
              </div>
              <span className="text-light-on-surface-variant">Header rows skipped automatically</span>
            </div>

            <div className="flex items-center justify-end gap-sm pt-sm border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-md py-sm rounded border border-light-outline-variant bg-transparent text-light-on-surface font-label text-label-md font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || parsedCsv.valid.length === 0}
                className="px-lg py-sm rounded bg-light-primary text-light-on-primary font-label text-label-md font-semibold border-0 cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Importing...' : `Import ${parsedCsv.valid.length} Students`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Suspend Confirmation */}
      <ConfirmModal
        isOpen={Boolean(suspendTarget)}
        title="Suspend Student Eligibility"
        message={
          suspendTarget
            ? `Suspend ${suspendTarget.full_name} (${suspendTarget.student_id}) from the verified roster? Their standing can be restored later.`
            : ''
        }
        confirmLabel="Suspend Student"
        isDanger
        onConfirm={confirmSuspend}
        onCancel={() => setSuspendTarget(null)}
      />

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={Boolean(deleteTargets && deleteTargets.length > 0)}
        title={
          deleteTargets && deleteTargets.length > 1
            ? `Remove ${deleteTargets.length} Student Records`
            : 'Remove Student Record'
        }
        message={
          deleteTargets && deleteTargets.length === 1
            ? `Permanently remove ${deleteTargets[0].full_name} (${deleteTargets[0].student_id}) from the student roster? This action is recorded in the audit log.`
            : `Permanently remove ${deleteTargets?.length || 0} selected student records from the roster? This action is recorded in the audit log.`
        }
        confirmLabel="Remove"
        isDanger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargets(null)}
      />
    </AdminLayout>
  );
};

export default StudentRoster;
