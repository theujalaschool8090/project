import { supabase } from '@/lib/supabase';
import { makeRoomId, jitsiRoomUrl } from '@/lib/liveClasses';

export type MeetingMode = 'in_person' | 'online';
export type MeetingStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';
export type AttendanceStatus = 'present' | 'late' | 'absent';
export type TaskStatus = 'pending' | 'completed';

export type StaffMeeting = {
  id: string;
  title: string;
  meeting_date: string;
  start_time: string;
  mode: MeetingMode;
  room_id: string | null;
  status: MeetingStatus;
  minutes: string;
  created_by: string | null;
  created_by_name: string;
  created_at: string;
  updated_at: string;
};

export type MeetingAttendance = {
  id: string;
  meeting_id: string;
  staff_user_id: string | null;
  staff_name: string;
  status: AttendanceStatus;
  marked_at: string;
};

export type StaffTask = {
  id: string;
  meeting_id: string | null;
  assigned_to: string;
  assigned_to_name: string;
  description: string;
  due_date: string;
  status: TaskStatus;
  completed_at: string | null;
  assigned_by: string | null;
  assigned_by_name: string;
  created_at: string;
};

export type StaffMeetingDraft = {
  title: string;
  meeting_date: string;
  start_time: string;
  mode: MeetingMode;
};

export type StaffMember = {
  id: string;
  full_name: string;
  role: string;
};

const UNREACHABLE = 'Could not reach the school server. Check your connection and try again.';

export function staffMeetingRoomId(title: string): string {
  const cleaned = title.replace(/[^A-Za-z0-9]/g, '').slice(0, 18) || 'Staff';
  const tail = crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase();
  return `UjalaStaff_${cleaned}_${tail}`;
}

export function staffMeetingUrl(roomId: string, displayName?: string): string {
  return jitsiRoomUrl(roomId, displayName);
}

export async function fetchStaffMeetings(): Promise<{ data: StaffMeeting[] | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('school_staff_meetings')
      .select('*')
      .order('meeting_date', { ascending: false })
      .order('start_time', { ascending: false });
    if (error) return { data: null, error: error.message };
    return { data: data as StaffMeeting[], error: null };
  } catch {
    return { data: null, error: UNREACHABLE };
  }
}

export async function createStaffMeeting(
  draft: StaffMeetingDraft,
  createdBy: string,
  createdByName: string,
): Promise<{ data: StaffMeeting | null; error: string | null }> {
  try {
    const roomId = draft.mode === 'online' ? staffMeetingRoomId(draft.title) : null;
    const { data, error } = await supabase
      .from('school_staff_meetings')
      .insert({
        title: draft.title.trim(),
        meeting_date: draft.meeting_date,
        start_time: draft.start_time.trim() || '10:00',
        mode: draft.mode,
        room_id: roomId,
        status: 'scheduled',
        created_by: createdBy,
        created_by_name: createdByName,
      })
      .select('*')
      .single();
    if (error) return { data: null, error: error.message };
    return { data: data as StaffMeeting, error: null };
  } catch {
    return { data: null, error: UNREACHABLE };
  }
}

export async function updateStaffMeeting(
  id: string,
  patch: Partial<Pick<StaffMeeting, 'title' | 'meeting_date' | 'start_time' | 'mode' | 'status' | 'minutes'>>,
): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase
      .from('school_staff_meetings')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (error) return { error: error.message };
    return { error: null };
  } catch {
    return { error: UNREACHABLE };
  }
}

export async function deleteStaffMeeting(id: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.from('school_staff_meetings').delete().eq('id', id);
    if (error) return { error: error.message };
    return { error: null };
  } catch {
    return { error: UNREACHABLE };
  }
}

export async function fetchMeetingAttendance(meetingId: string): Promise<{ data: MeetingAttendance[] | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('school_staff_meeting_attendance')
      .select('*')
      .eq('meeting_id', meetingId)
      .order('staff_name');
    if (error) return { data: null, error: error.message };
    return { data: data as MeetingAttendance[], error: null };
  } catch {
    return { data: null, error: UNREACHABLE };
  }
}

export async function setAttendance(
  meetingId: string,
  staffUserId: string,
  staffName: string,
  status: AttendanceStatus,
): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase
      .from('school_staff_meeting_attendance')
      .upsert(
        { meeting_id: meetingId, staff_user_id: staffUserId, staff_name: staffName, status, marked_at: new Date().toISOString() },
        { onConflict: 'meeting_id,staff_user_id' },
      );
    if (error) return { error: error.message };
    return { error: null };
  } catch {
    return { error: UNREACHABLE };
  }
}

export async function fetchMeetingTasks(meetingId: string): Promise<{ data: StaffTask[] | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('school_staff_tasks')
      .select('*')
      .eq('meeting_id', meetingId)
      .order('due_date');
    if (error) return { data: null, error: error.message };
    return { data: data as StaffTask[], error: null };
  } catch {
    return { data: null, error: UNREACHABLE };
  }
}

export async function createTask(
  meetingId: string | null,
  assignedTo: string,
  assignedToName: string,
  description: string,
  dueDate: string,
  assignedBy: string,
  assignedByName: string,
): Promise<{ data: StaffTask | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('school_staff_tasks')
      .insert({
        meeting_id: meetingId,
        assigned_to: assignedTo,
        assigned_to_name: assignedToName,
        description: description.trim(),
        due_date: dueDate,
        assigned_by: assignedBy,
        assigned_by_name: assignedByName,
      })
      .select('*')
      .single();
    if (error) return { data: null, error: error.message };
    return { data: data as StaffTask, error: null };
  } catch {
    return { data: null, error: UNREACHABLE };
  }
}

export async function toggleTaskStatus(taskId: string, current: TaskStatus): Promise<{ error: string | null }> {
  try {
    const completed = current === 'pending';
    const { error } = await supabase
      .from('school_staff_tasks')
      .update({
        status: completed ? 'completed' : 'pending',
        completed_at: completed ? new Date().toISOString() : null,
      })
      .eq('id', taskId);
    if (error) return { error: error.message };
    return { error: null };
  } catch {
    return { error: UNREACHABLE };
  }
}

export async function deleteTask(taskId: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.from('school_staff_tasks').delete().eq('id', taskId);
    if (error) return { error: error.message };
    return { error: null };
  } catch {
    return { error: UNREACHABLE };
  }
}

export async function fetchMyTasks(userId: string): Promise<{ data: StaffTask[] | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('school_staff_tasks')
      .select('*')
      .eq('assigned_to', userId)
      .order('due_date');
    if (error) return { data: null, error: error.message };
    return { data: data as StaffTask[], error: null };
  } catch {
    return { data: null, error: UNREACHABLE };
  }
}

export async function fetchUpcomingMeetings(): Promise<{ data: StaffMeeting[] | null; error: string | null }> {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from('school_staff_meetings')
      .select('*')
      .gte('meeting_date', today)
      .neq('status', 'cancelled')
      .order('meeting_date', { ascending: true })
      .order('start_time', { ascending: true })
      .limit(10);
    if (error) return { data: null, error: error.message };
    return { data: data as StaffMeeting[], error: null };
  } catch {
    return { data: null, error: UNREACHABLE };
  }
}

export async function fetchStaffMembers(): Promise<{ data: StaffMember[] | null; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, full_name, role')
      .in('role', ['teacher', 'office_assistant', 'admin', 'accountant', 'support_staff'])
      .eq('status', 'active')
      .order('full_name');
    if (error) return { data: null, error: error.message };
    return { data: data as StaffMember[], error: null };
  } catch {
    return { data: null, error: UNREACHABLE };
  }
}
