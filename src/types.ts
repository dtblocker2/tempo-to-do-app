export type Priority = 'none' | 'low' | 'medium' | 'high';
export type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';
/** Which repeat days an edit or delete applies to. */
export type RepeatScope = 'one' | 'future' | 'series';
export type WidgetTheme = 'minimalist' | 'brutalist' | 'simple';
export type WidgetTone = 'light' | 'dark' | 'auto';
export type WidgetDensity = 'compact' | 'comfortable' | 'roomy';
export type WidgetDye =
  | 'white'
  | 'orange'
  | 'magenta'
  | 'light_blue'
  | 'yellow'
  | 'lime'
  | 'pink'
  | 'gray'
  | 'cyan'
  | 'purple'
  | 'blue'
  | 'red';

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  dataUrl: string;
  /** Small preview image for fast display. */
  thumb?: string;
}

export interface Comment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface TaskLocation {
  label: string;
  lat: number;
  lng: number;
}

export interface Task {
  id: string;
  title: string;
  notes: string;
  listId: string;
  completed: boolean;
  completedAt?: string;
  /** Marked as won't do. */
  wontDo?: boolean;
  wontDoAt?: string;
  dueDate?: string;
  dueTime?: string;
  startDate?: string;
  startTime?: string;
  endDate?: string;
  endTime?: string;
  /** Set when this task was created from an external iCal feed. */
  ics?: { feedId: string; uid: string; occurrence: string };
  durationMin?: number;
  priority: Priority;
  tags: string[];
  subtasks: Subtask[];
  attachments: Attachment[];
  comments: Comment[];
  assignees: string[];
  reminders: number[];
  repeat: Repeat;
  /** For repeating tasks: every N days, weeks, months or years. Default 1. */
  repeatEvery?: number;
  /** For weekly repeat rules: weekday numbers, 0 = Sunday … 6 = Saturday. Examples: [1] for every Monday. */
  repeatDays?: number[];
  /** Original repeat date, kept when one occurrence is moved to another day. */
  repeatAnchorDate?: string;
  /** Last date a repeating task can land on (YYYY-MM-DD). */
  repeatUntil?: string;
  /** Total number of occurrences for a repeating task, including the first one. */
  repeatCount?: number;
  /** Which occurrence this task is (1-based). Used to stop at repeatCount. */
  repeatIndex?: number;
  /** Repeat dates (YYYY-MM-DD) skipped or replaced. The series hides on these dates. */
  repeatExceptions?: string[];
  constantReminder: boolean;
  location?: TaskLocation | null;
  quadrant?: 'q1' | 'q2' | 'q3' | 'q4';
  boardId?: string;
  columnId?: string;
  createdAt: string;
  order: number;
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  icon: string;
  background: string;
  members: string[];
  description?: string;
  /** Sound played for reminders of tasks on this list. Empty or missing uses the global sound. */
  reminderSound?: string;
  /** Chore lists hold optional tasks. Their completions and focus time stay out of statistics. */
  chore?: boolean;
}

export type FilterDue = 'any' | 'today' | 'week' | 'overdue' | 'no-date';
export type FilterStatus = 'active' | 'completed' | 'all';

export interface CustomFilter {
  id: string;
  name: string;
  priority: Priority | 'any';
  tags: string[];
  listIds: string[];
  due: FilterDue;
  status: FilterStatus;
}

export type HabitKind = 'check' | 'count' | 'duration';
export type HabitPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type HabitLog = Record<string, boolean | number>;

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  /** Weekly check-in target for daily habits. For goals: completions per period. */
  target: number;
  schedule: number[];
  log: HabitLog;
  createdAt: string;
  /** Recording style. Default: 'check' (single click). */
  kind?: HabitKind;
  /** Times per day needed for a 'count' habit. */
  countTarget?: number;
  /** Minutes needed for a 'duration' habit. */
  durationTarget?: number;
  /** When true, a scheduled day counts as done unless it is explicitly marked failed. */
  defaultDone?: boolean;
  /** Custom unit for count/duration habits, e.g. 'L', 'km'. */
  unit?: string;
  /** 'daily' is a habit. weekly / monthly / yearly are goals. */
  period?: HabitPeriod;
  /** Short note for a day, keyed by date (YYYY-MM-DD). */
  notes?: Record<string, string>;
  /** Paused habits stay in history but leave the daily list until resumed. */
  paused?: boolean;
}

export interface TaskHistoryEntry {
  id: string;
  taskId: string;
  /** List of the task when the action happened, used to keep chore history out of statistics. */
  listId?: string;
  title: string;
  action: 'completed' | 'reopened' | 'wontdo' | 'moved' | 'skipped';
  detail?: string;
  at: string;
}

export type CountdownStyle = 'gradient' | 'glass' | 'solid' | 'minimal';
export type CountdownFont = 'sans' | 'serif' | 'mono' | 'rounded';

export interface CountdownEvent {
  id: string;
  title: string;
  date: string;
  time?: string;
  color: string;
  note?: string;
  repeat?: Repeat;
  /** Emoji or short symbol shown with the moment. */
  icon?: string;
  /** Visual style of the hero and card. */
  style?: CountdownStyle;
  /** Font family for the moment title and numbers. */
  font?: CountdownFont;
  /** Show seconds in the hero timer. Default true. */
  showSeconds?: boolean;
  /** Keep this moment at the top of the list. */
  pinned?: boolean;
}

export interface CalendarFeed {
  id: string;
  name: string;
  url: string;
  listId: string;
  color: string;
  lastSyncedAt?: string;
  /** Last time a sync was tried, used to space out retries after a failure. */
  lastAttemptAt?: string;
  lastError?: string;
  eventCount?: number;
}

export interface KanbanColumn {
  id: string;
  title: string;
  color: string;
}

export interface KanbanBoard {
  id: string;
  name: string;
  description?: string;
  columns: KanbanColumn[];
  createdAt: string;
}

export interface CourseMark {
  id: string;
  title: string;
  gained: number;
  total: number;
  weight: number;
}

export interface ClassInfo {
  id: string;
  name: string;
  professor: string;
  contact: string;
  office: string;
  color: string;
  /** Weekday numbers, 0 = Sunday … 6 = Saturday. */
  days: number[];
  /** Attendance percent below which the class is critical. */
  critical: number;
  /** Marks / assessments for this course. */
  marks?: CourseMark[];
  /** First day the class schedule applies. */
  startDate: string;
  createdAt: string;
}

export type ClassMark = 'present' | 'absent' | 'cancelled';

export interface ClassRecord {
  id: string;
  classId: string;
  date: string;
  /** Missing status on an extra session means it is not marked yet. */
  status?: ClassMark;
  /** 'regular' marks a scheduled day. 'extra' is a surprise or rescheduled class. */
  kind: 'regular' | 'extra';
  note?: string;
  /** For a rescheduled origin: the new date. */
  movedTo?: string;
  /** For the destination of a reschedule: the original date. */
  movedFrom?: string;
}

export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  category: string;
  date: string;
  note: string;
  createdAt: string;
}

export interface WishItem {
  id: string;
  name: string;
  target: number;
  saved: number;
  color: string;
  /** Emoji or short symbol shown on the wish card. */
  icon?: string;
  note?: string;
  createdAt: string;
}

export interface LoanItem {
  id: string;
  direction: 'lent' | 'borrowed';
  item: string;
  person: string;
  photo?: string;
  description?: string;
  date: string;
  returned: boolean;
  returnedAt?: string;
  createdAt: string;
}

export interface DiaryImage {
  id: string;
  name: string;
  dataUrl: string;
}

export interface DiaryFontFile {
  id: string;
  name: string;
  /** CSS font-family name used to load and render the font. */
  family: string;
  dataUrl: string;
  format: string;
}

export type DiaryFont = 'sans' | 'serif' | 'mono' | 'hand';
export type DiaryStyle = 'plain' | 'card' | 'lined' | 'sticker';

export type DiaryEntryKind = 'text' | 'drawing';
export type CanvasPaper = 'bamboo' | 'cream' | 'white' | 'lined' | 'grid' | 'dots' | 'dark';
export type CanvasBrush = 'pen' | 'pencil' | 'crayon' | 'watercolor' | 'charcoal' | 'highlighter' | 'eraser';
export type CanvasShapeKind =
  | 'line'
  | 'arrow'
  | 'rect'
  | 'roundRect'
  | 'ellipse'
  | 'triangle'
  | 'rightTriangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star'
  | 'heart'
  | 'cloud'
  | 'plus'
  | 'bubble';

export interface CanvasPoint {
  x: number;
  y: number;
  t: number;
  p: number;
}

export interface CanvasStroke {
  id: string;
  kind: 'stroke';
  tool: CanvasBrush;
  color: string;
  opacity: number;
  size: number;
  velocity: number;
  points: CanvasPoint[];
  /** Rotation in radians around the object centre. */
  rotation?: number;
}

export interface CanvasImageObject {
  id: string;
  kind: 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  dataUrl: string;
  name?: string;
  rotation?: number;
}

export interface CanvasShapeObject {
  id: string;
  kind: 'shape';
  shape: CanvasShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  /** End point for line and arrow shapes. */
  x2?: number;
  y2?: number;
  color: string;
  strokeWidth: number;
  fill: boolean;
  opacity: number;
}

export interface CanvasTextObject {
  id: string;
  kind: 'text';
  x: number;
  y: number;
  rotation?: number;
  text: string;
  color: string;
  size: number;
  font: string;
  bold?: boolean;
  italic?: boolean;
}

export type CanvasObject = CanvasStroke | CanvasImageObject | CanvasShapeObject | CanvasTextObject;

export interface DiaryCanvasLayer {
  id: string;
  name: string;
  visible: boolean;
  objects: CanvasObject[];
}

export interface DiaryCanvasDoc {
  version: 1;
  width: number;
  height: number;
  /** The smallest height for this page size. The page grows longer when content needs it. */
  baselineHeight: number;
  paper: CanvasPaper;
  layers: DiaryCanvasLayer[];
  activeLayerId: string;
}

export interface DiaryEntry {
  id: string;
  date: string;
  /** Drawing pages use the canvas editor. Old entries without a kind are text entries. */
  kind?: DiaryEntryKind;
  /** Editable layers for a drawing page. */
  canvas?: DiaryCanvasDoc;
  title: string;
  content: string;
  font: DiaryFont;
  /** Imported font family name. Takes priority over the built-in font. */
  customFont?: string;
  /** Base text size in pixels. */
  fontSize?: number;
  color: string;
  style: DiaryStyle;
  images: DiaryImage[];
  /** Files attached to this entry (audio, video, PDF, documents, etc.). */
  attachments?: Attachment[];
  background?: string;
  /** Solid background colour of the page, like a Keep note. */
  bgColor?: string;
  /** Labels used to filter entries. */
  tags?: string[];
  /** Private entries need the app PIN before they open. */
  locked?: boolean;
  /** Flattened preview of the drawing as a PNG data URL (also used for old drawings). */
  drawing?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FocusSegment {
  start: string;
  end: string;
}

export type FocusKind = 'pomodoro' | 'stopwatch';

export interface FocusSession {
  id: string;
  taskId?: string;
  minutes: number;
  endedAt: string;
  startedAt?: string;
  kind?: FocusKind;
  /** Work intervals only. Paused time is removed. */
  segments?: FocusSegment[];
}

export interface Collaborator {
  id: string;
  name: string;
  email: string;
  color: string;
  initials: string;
  avatar?: string;
}

export interface TimelineLayers {
  tasks: boolean;
  focus: boolean;
  events: boolean;
  habits: boolean;
  countdowns: boolean;
}

export interface Settings {
  theme: 'light' | 'dark';
  accent: string;
  dailyReminderOn: boolean;
  dailyReminder: string;
  notificationSound: boolean;
  weekStartsOn: number;
  timezone: string;
  compact: boolean;
  focusMinutes: number;
  shortBreak: number;
  longBreak: number;
  longBreakEvery: number;
  /** Start the next focus session or break automatically when a timer ends. */
  autoStartNext?: boolean;
  /** Sound played when a timer or break ends. */
  timerSound: string;
  /** Turn Do Not Disturb on while a focus session runs. */
  dndOnFocus?: boolean;
  /** Show seconds in the full screen timer. */
  showSeconds?: boolean;
  /** Default reminder sound. Lists can override it. */
  reminderSound: string;
  timeline: TimelineLayers;
  showTaskDetails: boolean;
  /** Hide completed tasks from calendar timelines. */
  hideCompletedInTimeline?: boolean;
  /** Active hours for the timeline, as HH:MM. */
  activeStart?: string;
  activeEnd?: string;
  /** Hide hours outside the active range on time grids. */
  collapseInactive?: boolean;
  widgetTheme: WidgetTheme;
  widgetDye: WidgetDye;
  /** Light, dark, or follow the phone's night mode. */
  widgetTone?: WidgetTone;
  /** Background opacity, 0 = clear and 100 = solid. */
  widgetOpacity?: number;
  /** Corner roundness in dp. */
  widgetRadius?: number;
  /** Text scale, 1 = normal. */
  widgetFontScale?: number;
  /** Row spacing. */
  widgetDensity?: WidgetDensity;
  /** Show the colour bar at the top of each widget. */
  widgetAccentBar?: boolean;
  /** Show times, dates, counts and other secondary text. */
  widgetDetails?: boolean;
  /** Show quick action buttons in the Today widget. */
  widgetQuickActions?: boolean;
}

export interface Profile {
  name: string;
  email: string;
  phone: string;
  bio: string;
  location: string;
  birthday?: string;
  school?: string;
  major?: string;
  hobbies?: string;
  emergencyContact?: string;
  notes?: string;
  avatar?: string;
  updatedAt: string;
}

export interface AppData {
  version: number;
  lists: TaskList[];
  tasks: Task[];
  habits: Habit[];
  countdowns: CountdownEvent[];
  filters: CustomFilter[];
  boards: KanbanBoard[];
  classes: ClassInfo[];
  classRecords: ClassRecord[];
  transactions: Transaction[];
  wishlist: WishItem[];
  loans: LoanItem[];
  diaries: DiaryEntry[];
  diaryFonts?: DiaryFontFile[];
  /** Files stored in the diary section, not tied to an entry. */
  diaryFiles?: Attachment[];
  focusSessions: FocusSession[];
  calendarFeeds: CalendarFeed[];
  collaborators: Collaborator[];
  currentUserId: string;
  settings: Settings;
  profile?: Profile;
  /** Recent task actions: completed, skipped, moved and won't do. */
  taskHistory?: TaskHistoryEntry[];
  /** Monthly spending limit by expense category. */
  budgets?: Record<string, number>;
  /** Deleted tasks and diary entries. They leave after 30 days. */
  trash?: TrashItem[];
}

export interface TrashItem {
  id: string;
  kind: 'task' | 'diary';
  deletedAt: string;
  title: string;
  data: Task | DiaryEntry;
}

export type SmartId = 'today' | 'inbox' | 'next7' | 'all' | 'completed' | 'wontdo';

export type NavTarget =
  | { kind: 'home' }
  | { kind: 'smart'; id: SmartId }
  | { kind: 'list'; id: string }
  | { kind: 'filter'; id: string }
  | { kind: 'calendar' }
  | { kind: 'focus' }
  | { kind: 'habits' }
  | { kind: 'kanban' }
  | { kind: 'attendance' }
  | { kind: 'money' }
  | { kind: 'countdown' }
  | { kind: 'diary' }
  | { kind: 'loans' }
  | { kind: 'stats' }
  | { kind: 'guide' }
  | { kind: 'account' }
  | { kind: 'trash' };

export type ViewMode = 'list' | 'board' | 'timeline';

export type WidgetConfigKind = 'countdown' | 'taskList' | 'habitList' | 'timelineList' | 'goalList' | 'moneyList' | 'heatmapList';

export type SettingsTab = 'appearance' | 'widgets' | 'timeline' | 'notifications' | 'integrations' | 'security' | 'data' | 'shortcuts';

export type ModalState =
  | { type: 'quickAdd'; defaults?: { listId?: string; dueDate?: string; dueTime?: string; text?: string } }
  | { type: 'list'; listId?: string; chore?: boolean }
  | { type: 'filter'; filterId?: string }
  | { type: 'habit'; habitId?: string; period?: HabitPeriod }
  | { type: 'habitList' }
  | { type: 'event'; eventId?: string }
  | { type: 'widgetConfig'; widgetId: number; kind?: WidgetConfigKind }
  | { type: 'share'; listId: string }
  | { type: 'settings'; tab?: SettingsTab }
  | { type: 'shortcuts' }
  | { type: 'command' };
