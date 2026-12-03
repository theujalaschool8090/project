import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Clock, ExternalLink, Mic, Pencil, Plus, Printer, Trash2, Users, Video, X } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { SchoolLogo } from '@/components/SchoolLogo';
import { SCHOOL_NAME } from '@/lib/noticeText';
import { usePrintSheet } from '@/lib/usePrintSheet';
import { LiveClassStage } from '@/components/LiveClassStage';
import { formatDay } from '@/lib/fees';
import {
  createStaffMeeting, deleteStaffMeeting, fetchStaffMeetings, updateStaffMeeting,
  fetchMeetingAttendance, setAttendance as upsertAttendance,
  fetchMeetingTasks, createTask, toggleTaskStatus, deleteTask,
  fetchStaffMembers, staffMeetingUrl,
  type StaffMeeting, type MeetingMode, type MeetingStatus, type AttendanceStatus,
  type StaffTask, type StaffMember,
} from '@/lib/staffMeetings';

type MeetingTab = 'list' | 'detail';

export function StaffMeetingModule({ onToast }: { onToast: (message: string) => void }) {
  const { profile } = useAuth();
  const canManage = profile?.role === 'admin' || profile?.role === 'office_assistant';

  const [tab, setTab] = useState<MeetingTab>('list');
  const [meetings, setMeetings] = useState<StaffMeeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  // form state
  const [title, setTitle] = useState('');
  const [meetingDate, setMeetingDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [mode, setMode] = useState<MeetingMode>('in_person');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data } = await fetchStaffMeetings();
    setMeetings(data ?? []);
    setLoading(false);
  };

  const loadStaff = async () => {
    const { data } = await fetchStaffMembers();
    setStaff(data ?? []);
  };

  useEffect(() => { void load(); void loadStaff(); }, []);

  const selected = meetings.find((m) => m.id === selectedId) ?? null;

  const saveMeeting = async () => {
    if (title.trim().length < 3) { onToast('Please enter a meeting title.'); return; }
    if (!profile) return;
    setSaving(true);
    const { data, error } = await createStaffMeeting(
      { title, meeting_date: meetingDate, start_time: startTime, mode },
      profile.id,
      profile.full_name,
    );
    setSaving(false);
    if (error || !data) { onToast(error ?? 'Could not create the meeting.'); return; }
    setShowForm(false);
    setTitle('');
    setMeetingDate(new Date().toISOString().slice(0, 10));
    setStartTime('10:00');
    setMode('in_person');
    await load();
    setSelectedId(data.id);
    setTab('detail');
    onToast('Meeting scheduled.');
  };

  const removeMeeting = async (id: string) => {
    const { error } = await deleteStaffMeeting(id);
    if (error) { onToast(error); return; }
    if (selectedId === id) { setSelectedId(null); setTab('list'); }
    await load();
    onToast('Meeting deleted.');
  };

  const startLive = async (meeting: StaffMeeting) => {
    const { error } = await updateStaffMeeting(meeting.id, { status: 'live' });
    if (error) { onToast(error); return; }
    await load();
  };

  const endLive = async (meeting: StaffMeeting) => {
    const { error } = await updateStaffMeeting(meeting.id, { status: 'ended' });
    if (error) { onToast(error); return; }
    await load();
  };

  if (tab === 'detail' && selected) {
    return (
      <MeetingDetail
        meeting={selected}
        staff={staff}
        canManage={canManage}
        profileId={profile?.id ?? ''}
        profileName={profile?.full_name ?? ''}
        onBack={() => { setTab('list'); setSelectedId(null); }}
        onToast={onToast}
        onReload={load}
        onStartLive={() => void startLive(selected)}
        onEndLive={() => void endLive(selected)}
        onDelete={() => void removeMeeting(selected.id)}
      />
    );
  }

  return (
    <div className="staff-meeting-module">
      <div className="behavior-toolbar">
        <h2>Staff &amp; Teachers Meetings</h2>
        <div className="behavior-toolbar-actions">
          {canManage && (
            <button className="primary-button" onClick={() => setShowForm((v) => !v)}>
              <Plus size={16} /> Schedule Meeting
            </button>
          )}
        </div>
      </div>

      {showForm && canManage && (
        <div className="behavior-edit-form">
          <div className="behavior-edit-grid">
            <label className="control-field">Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Monthly Staff Review" />
            </label>
            <label className="control-field">Date
              <input type="date" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} />
            </label>
            <label className="control-field">Start time
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </label>
            <label className="control-field">Mode
              <select value={mode} onChange={(e) => setMode(e.target.value as MeetingMode)}>
                <option value="in_person">In-Person</option>
                <option value="online">Online Live Meeting</option>
              </select>
            </label>
          </div>
          <div className="behavior-edit-grid">
            <button className="secondary-button" onClick={() => setShowForm(false)}>Cancel</button>
            <button className="primary-button" onClick={() => void saveMeeting()} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      )}

      <div className="panel">
        {loading && <div className="empty-state large">Loading meetings…</div>}
        {!loading && meetings.length === 0 && <div className="empty-state large">No meetings scheduled yet.</div>}
        {meetings.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Title</th><th>Date</th><th>Time</th><th>Mode</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {meetings.map((m) => (
                  <tr key={m.id} className="clickable-row" onClick={() => { setSelectedId(m.id); setTab('detail'); }}>
                    <td><strong>{m.title}</strong></td>
                    <td>{formatDay(m.meeting_date)}</td>
                    <td>{m.start_time}</td>
                    <td>{m.mode === 'online' ? <><Video size={14} /> Online</> : <><Users size={14} /> In-Person</>}</td>
                    <td><span className={`meeting-status-pill meeting-${m.status}`}>{m.status}</span></td>
                    <td>
                      {canManage && (
                        <button className="row-action-btn row-action-danger" onClick={(e) => { e.stopPropagation(); void removeMeeting(m.id); }} title="Delete">
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function MeetingDetail({
  meeting, staff, canManage, profileId, profileName, onBack, onToast, onReload, onStartLive, onEndLive, onDelete,
}: {
  meeting: StaffMeeting;
  staff: StaffMember[];
  canManage: boolean;
  profileId: string;
  profileName: string;
  onBack: () => void;
  onToast: (message: string) => void;
  onReload: () => void;
  onStartLive: () => void;
  onEndLive: () => void;
  onDelete: () => void;
}) {
  const [attendance, setAttendance] = useState<MeetingAttendanceRow[]>([]);
  const [tasks, setTasks] = useState<StaffTask[]>([]);
  const [minutes, setMinutes] = useState(meeting.minutes);
  const [minutesDirty, setMinutesDirty] = useState(false);
  const [savingMinutes, setSavingMinutes] = useState(false);
  const [roomReady, setRoomReady] = useState(false);
  const [printing, setPrinting] = useState(false);

  // task form
  const [taskStaffId, setTaskStaffId] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDue, setTaskDue] = useState(new Date().toISOString().slice(0, 10));

  type MeetingAttendanceRow = { id: string; staff_user_id: string | null; staff_name: string; status: AttendanceStatus };
  const meetingUrl = meeting.room_id ? staffMeetingUrl(meeting.room_id, profileName) : '';

  const loadAttendance = async () => {
    const { data } = await fetchMeetingAttendance(meeting.id);
    if (data) setAttendance(data.map((d) => ({ id: d.id, staff_user_id: d.staff_user_id, staff_name: d.staff_name, status: d.status })));
  };

  const loadTasks = async () => {
    const { data } = await fetchMeetingTasks(meeting.id);
    if (data) setTasks(data);
  };

  useEffect(() => { setMinutes(meeting.minutes); setMinutesDirty(false); void loadAttendance(); void loadTasks(); }, [meeting.id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void loadAttendance(); void loadTasks(); }, [meeting.id]);

  const saveMinutes = async () => {
    setSavingMinutes(true);
    const { error } = await updateStaffMeeting(meeting.id, { minutes });
    setSavingMinutes(false);
    if (error) { onToast(error); return; }
    setMinutesDirty(false);
    onToast('Meeting minutes saved.');
    void onReload();
  };

  const markAttendance = async (member: StaffMember, status: AttendanceStatus) => {
    if (!canManage) return;
    const { error } = await upsertAttendance(meeting.id, member.id, member.full_name, status);
    if (error) { onToast(error); return; }
    await loadAttendance();
  };

  const attendanceFor = (userId: string) => attendance.find((a) => a.staff_user_id === userId)?.status;

  const addTask = async () => {
    if (!taskStaffId) { onToast('Select a teacher first.'); return; }
    if (taskDesc.trim().length < 3) { onToast('Enter a task description.'); return; }
    const member = staff.find((s) => s.id === taskStaffId);
    if (!member) return;
    const { error } = await createTask(meeting.id, member.id, member.full_name, taskDesc, taskDue, profileId, profileName);
    if (error) { onToast(error); return; }
    setTaskStaffId(''); setTaskDesc(''); setTaskDue(new Date().toISOString().slice(0, 10));
    await loadTasks();
    onToast('Task assigned.');
  };

  const toggleTask = async (task: StaffTask) => {
    const { error } = await toggleTaskStatus(task.id, task.status);
    if (error) { onToast(error); return; }
    await loadTasks();
  };

  const removeTask = async (taskId: string) => {
    if (!canManage) return;
    const { error } = await deleteTask(taskId);
    if (error) { onToast(error); return; }
    await loadTasks();
  };

  // print
  const printContent = useMemo(() => (
    <StaffMeetingPrintSheet
      meeting={meeting}
      attendance={attendance}
      tasks={tasks}
      minutes={minutes}
    />
  ), [meeting, attendance, tasks, minutes]);

  const printSheet = usePrintSheet(printing, printContent);

  const print = () => {
    setPrinting(true);
    window.setTimeout(() => { window.print(); setPrinting(false); }, 150);
  };

  const isLive = meeting.status === 'live';
  const showLiveRoom = meeting.mode === 'online' && (isLive || meeting.status === 'scheduled');

  return (
    <div className="staff-meeting-module">
      {printSheet}
      <div className="behavior-toolbar">
        <div className="staff-meeting-detail-head">
          <button className="secondary-button" onClick={onBack}><X size={16} /> Back</button>
          <h2>{meeting.title}</h2>
        </div>
        <div className="behavior-toolbar-actions">
          <button className="secondary-button" onClick={print}><Printer size={16} /> Print Summary</button>
          {canManage && meeting.mode === 'online' && !isLive && meeting.status !== 'ended' && (
            <button className="primary-button" onClick={onStartLive}><Video size={16} /> Start Live Meeting</button>
          )}
          {canManage && isLive && (
            <button className="secondary-button" onClick={onEndLive}><Clock size={16} /> End Meeting</button>
          )}
          {canManage && (
            <button className="row-action-btn row-action-danger" onClick={onDelete} title="Delete meeting"><Trash2 size={15} /></button>
          )}
        </div>
      </div>

      <div className="staff-meeting-meta">
        <span><CalendarDays size={15} /> {formatDay(meeting.meeting_date)}</span>
        <span><Clock size={15} /> {meeting.start_time}</span>
        <span>{meeting.mode === 'online' ? <><Video size={15} /> Online</> : <><Users size={15} /> In-Person</>}</span>
        <span className={`meeting-status-pill meeting-${meeting.status}`}>{meeting.status}</span>
      </div>

      {showLiveRoom && (
        <section className="panel staff-meeting-live">
          <div className="staff-meeting-live-head">
            <h3>Live Meeting Room</h3>
            <button type="button" className="live-secondary" onClick={() => setRoomReady((v) => !v)}>
              {roomReady ? 'Hide the room' : 'Show the room'}
            </button>
          </div>
          {roomReady ? (
            <LiveClassStage mode="video" meetingUrl={meetingUrl} meetingLabel={`${meeting.title} — Staff Meeting`} />
          ) : (
            <div className="live-stage-placeholder">
              <Video size={34} strokeWidth={1.6} />
              <strong>{isLive ? 'Meeting is live' : 'Meeting room ready'}</strong>
              <small>Press "Show the room" to open the camera and microphone. A backup "Open meeting in new tab" link is available if the room is blocked.</small>
              <a className="live-ctl link" href={meetingUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> Open meeting in new tab
              </a>
            </div>
          )}
        </section>
      )}

      <div className="staff-meeting-body">
        <div className="staff-meeting-side">
          <section className="panel">
            <h3>Meeting Minutes / Key Points</h3>
            <textarea
              className="staff-meeting-minutes"
              value={minutes}
              onChange={(e) => { setMinutes(e.target.value); setMinutesDirty(true); }}
              placeholder="Write the key points discussed, decisions made, and action items…"
              rows={12}
              disabled={!canManage}
            />
            {canManage && minutesDirty && (
              <button className="primary-button staff-meeting-save-minutes" onClick={() => void saveMinutes()} disabled={savingMinutes}>
                {savingMinutes ? 'Saving…' : 'Save minutes'}
              </button>
            )}
          </section>

          <section className="panel">
            <h3>Staff Attendance</h3>
            <div className="staff-attendance-list">
              {staff.length === 0 && <p className="muted">No staff members found.</p>}
              {staff.map((member) => {
                const current = attendanceFor(member.id);
                return (
                  <div key={member.id} className="staff-attendance-row">
                    <span className="staff-attendance-name">{member.full_name}</span>
                    <div className="staff-attendance-btns">
                      {(['present', 'late', 'absent'] as AttendanceStatus[]).map((s) => (
                        <button
                          key={s}
                          className={`staff-attendance-btn${current === s ? ' active' : ''} staff-att-${s}`}
                          onClick={() => void markAttendance(member, s)}
                          disabled={!canManage}
                        >
                          {s === 'present' ? <Check size={13} /> : s === 'late' ? <Clock size={13} /> : <X size={13} />}
                          {s.charAt(0).toUpperCase() + s.slice(1)}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="staff-meeting-side">
          <section className="panel">
            <h3>Assigned Tasks</h3>
            {canManage && (
              <div className="staff-task-form">
                <select value={taskStaffId} onChange={(e) => setTaskStaffId(e.target.value)}>
                  <option value="">Select teacher…</option>
                  {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
                <input value={taskDesc} onChange={(e) => setTaskDesc(e.target.value)} placeholder="Task description" />
                <input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
                <button className="primary-button" onClick={() => void addTask()}><Plus size={15} /> Assign</button>
              </div>
            )}
            <div className="staff-task-list">
              {tasks.length === 0 && <p className="muted">No tasks assigned yet.</p>}
              {tasks.map((task) => (
                <div key={task.id} className={`staff-task-row${task.status === 'completed' ? ' done' : ''}`}>
                  <button
                    className="staff-task-check"
                    onClick={() => void toggleTask(task)}
                    title={task.status === 'completed' ? 'Mark as pending' : 'Mark as completed'}
                  >
                    {task.status === 'completed' && <Check size={14} />}
                  </button>
                  <div className="staff-task-info">
                    <strong>{task.assigned_to_name}</strong>
                    <span>{task.description}</span>
                    <small>Due: {formatDay(task.due_date)}</small>
                  </div>
                  {canManage && (
                    <button className="row-action-btn row-action-danger" onClick={() => void removeTask(task.id)} title="Remove task">
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function StaffMeetingPrintSheet({
  meeting, attendance, tasks, minutes,
}: {
  meeting: StaffMeeting;
  attendance: { staff_name: string; status: AttendanceStatus }[];
  tasks: StaffTask[];
  minutes: string;
}) {
  const present = attendance.filter((a) => a.status === 'present').length;
  const late = attendance.filter((a) => a.status === 'late').length;
  const absent = attendance.filter((a) => a.status === 'absent').length;

  return (
    <div className="print-sheet">
      <div className="print-sheet-header">
        <SchoolLogo alt="SchoolDesk" />
        <div>
          <h1>{SCHOOL_NAME}</h1>
          <p>Staff Meeting Summary</p>
        </div>
      </div>
      <div className="print-sheet-meta">
        <div><strong>Title:</strong> {meeting.title}</div>
        <div><strong>Date:</strong> {formatDay(meeting.meeting_date)} at {meeting.start_time}</div>
        <div><strong>Mode:</strong> {meeting.mode === 'online' ? 'Online Live Meeting' : 'In-Person'}</div>
        <div><strong>Status:</strong> {meeting.status}</div>
      </div>

      <h2 className="print-sheet-h2">Attendance Summary</h2>
      <p>Present: {present} &nbsp; Late: {late} &nbsp; Absent: {absent}</p>
      {attendance.length > 0 && (
        <table className="print-sheet-table">
          <thead><tr><th>Staff Member</th><th>Status</th></tr></thead>
          <tbody>
            {attendance.map((a, i) => (
              <tr key={i}><td>{a.staff_name}</td><td>{a.status.charAt(0).toUpperCase() + a.status.slice(1)}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      {minutes.trim() && (
        <>
          <h2 className="print-sheet-h2">Meeting Minutes / Key Points</h2>
          <div className="print-sheet-minutes">{minutes}</div>
        </>
      )}

      {tasks.length > 0 && (
        <>
          <h2 className="print-sheet-h2">Assigned Tasks</h2>
          <table className="print-sheet-table">
            <thead><tr><th>Assigned To</th><th>Task</th><th>Due Date</th><th>Status</th></tr></thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>{t.assigned_to_name}</td>
                  <td>{t.description}</td>
                  <td>{formatDay(t.due_date)}</td>
                  <td>{t.status === 'completed' ? 'Completed' : 'Pending'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <div className="print-sheet-signatures">
        <div className="print-sheet-sig"><span>Recorded by</span></div>
        <div className="print-sheet-sig"><span>Principal / Chairperson</span></div>
      </div>
    </div>
  );
}
