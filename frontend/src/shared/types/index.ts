// Shared domain types mirroring the backend schema (database/schema.sql).

export interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  designation?: string | null;
  avatar_url?: string | null;
  salutation?: string | null;
  mobile?: string | null;
  country?: string | null;
  gender?: string | null;
  language?: string | null;
  email_notifications?: boolean;
  google_calendar?: boolean;
}

export interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: string;
  designation?: string | null;
  avatar_url?: string | null;
  mobile?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ManagedUserInput {
  name: string;
  email: string;
  password?: string;
  role?: string;
  designation?: string | null;
  mobile?: string | null;
  is_active?: boolean;
}

export interface Client {
  id: number;
  salutation?: string | null;
  name: string;
  email?: string | null;
  country?: string | null;
  mobile?: string | null;
  mobile_country_code?: string | null;
  gender?: string | null;
  language?: string | null;
  category?: string | null;
  sub_category?: string | null;
  login_allowed?: boolean;
  email_notifications?: boolean;
  company_name?: string | null;
  website?: string | null;
  tax_name?: string | null;
  gst_number?: string | null;
  office_phone?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  address?: string | null;
  shipping_address?: string | null;
  note?: string | null;
  status: string;
  avatar_url?: string | null;
  company_logo_url?: string | null;
  added_by?: number | null;
  added_by_name?: string | null;
  added_by_avatar?: string | null;
  added_by_designation?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientInput {
  salutation?: string;
  name: string;
  email?: string;
  password?: string;
  country?: string;
  mobile?: string;
  mobile_country_code?: string;
  gender?: string;
  language?: string;
  category?: string;
  sub_category?: string;
  login_allowed?: boolean;
  email_notifications?: boolean;
  company_name?: string;
  website?: string;
  tax_name?: string;
  gst_number?: string;
  office_phone?: string;
  city?: string;
  state?: string;
  postal_code?: string;
  address?: string;
  shipping_address?: string;
  note?: string;
  status?: string;
  avatar_url?: string | null;
  company_logo_url?: string | null;
  added_by?: number | string | null;
}

export interface ClientCategory {
  id: number;
  name: string;
}

export interface ClientSubCategory {
  id: number;
  category_id: number;
  name: string;
}

export interface ClientStats {
  total_projects: number;
  total_earnings: number;
  due_invoices: number;
}

export interface ClientProject {
  id: number;
  client_id: number;
  code?: string | null;
  name: string;
  members?: string | null;
  member_ids?: number[];
  start_date?: string | null;
  deadline?: string | null;
  status: string;
  progress: number;
  created_at: string;
  updated_at: string;
}

export interface ClientInvoice {
  id: number;
  client_id: number;
  code?: string | null;
  invoice_no: string;
  project_name?: string | null;
  total: number;
  paid: number;
  unpaid?: number;
  invoice_date?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ClientEstimate {
  id: number;
  client_id: number;
  estimate_no: string;
  project_name?: string | null;
  total: number;
  valid_till?: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ClientCreditNote {
  id: number;
  client_id: number;
  credit_note_no: string;
  invoice_ref?: string | null;
  name?: string | null;
  total: number;
  credit_note_date?: string | null;
  status: string;
  created_at: string;
}

export interface ClientPayment {
  id: number;
  client_id: number;
  code?: string | null;
  project_name?: string | null;
  invoice_no?: string | null;
  order_no?: string | null;
  amount: number;
  paid_on?: string | null;
  payment_gateway?: string | null;
  status: string;
  created_at: string;
}

export interface ClientContactRecord {
  id: number;
  client_id: number;
  title?: string | null;
  salutation?: string | null;
  name: string;
  email?: string | null;
  phone?: string | null;
  country?: string | null;
  mobile?: string | null;
  mobile_country_code?: string | null;
  address?: string | null;
  gender?: string | null;
  language?: string | null;
  login_allowed?: boolean;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientDocument {
  id: number;
  client_id: number;
  file_name: string;
  file_url: string;
  file_size?: number | null;
  mime_type?: string | null;
  created_at: string;
}

export interface ClientNote {
  id: number;
  client_id: number;
  title: string;
  note_type: string;
  details: string;
  created_at: string;
  updated_at: string;
}

export interface ClientTicket {
  id: number;
  client_id: number;
  subject: string;
  status: string;
  priority: string;
  created_at: string;
}

export interface ClientOrder {
  id: number;
  client_id: number;
  order_no: string;
  total: number;
  status: string;
  created_at: string;
}

export interface Lead {
  id: number;
  salutation?: string | null;
  name: string;
  email?: string | null;
  lead_source_id?: number | null;
  lead_source_name?: string | null;
  added_by?: number | null;
  added_by_name?: string | null;
  lead_owner_id?: number | null;
  lead_owner_name?: string | null;
  company_name?: string | null;
  website?: string | null;
  mobile?: string | null;
  office_phone?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
  postal_code?: string | null;
  address?: string | null;
  auto_convert_to_client?: boolean;
  created_at: string;
  updated_at: string;
  added_by_designation?: string | null;
  added_by_avatar?: string | null;
  lead_owner_designation?: string | null;
  lead_owner_avatar?: string | null;
}

export interface LeadInput {
  salutation?: string;
  name: string;
  email?: string;
  lead_source_id?: number | string | null;
  added_by?: number | string | null;
  lead_owner_id?: number | string | null;
  company_name?: string;
  website?: string;
  mobile?: string;
  office_phone?: string;
  country?: string;
  state?: string;
  city?: string;
  postal_code?: string;
  address?: string;
  auto_convert_to_client?: boolean;
}

export interface Deal {
  id: number;
  name: string;
  lead_contact_id?: number | null;
  lead_name?: string | null;
  lead_email?: string | null;
  lead_mobile?: string | null;
  lead_company_name?: string | null;
  pipeline_id: number;
  pipeline_name?: string | null;
  stage_id: number;
  stage_name?: string | null;
  stage_color?: string | null;
  category?: string | null;
  agent_id?: number | null;
  agent_name?: string | null;
  agent_designation?: string | null;
  agent_avatar?: string | null;
  watcher_id?: number | null;
  watcher_name?: string | null;
  watcher_designation?: string | null;
  watcher_avatar?: string | null;
  value: number;
  currency: string;
  products?: string | null;
  close_date?: string | null;
  next_follow_up?: string | null;
  contact_details?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DealInput {
  name: string;
  lead_contact_id?: number | string | null;
  pipeline_id: number | string;
  stage_id?: number | string;
  category?: string;
  agent_id?: number | string | null;
  watcher_id?: number | string | null;
  value?: number;
  currency?: string;
  products?: string;
  close_date?: string | null;
  next_follow_up?: string | null;
  contact_details?: string;
}

export interface DealFile {
  id: number;
  deal_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  file_name: string;
  file_url: string;
  file_size?: number | null;
  mime_type?: string | null;
  created_at: string;
}

export interface DealFileInput {
  file_name: string;
  file_url: string;
  file_size?: number;
  mime_type?: string;
}

export interface DealFollowUp {
  id: number;
  deal_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  next_follow_up: string;
  remark?: string | null;
  status: 'pending' | 'completed' | string;
  created_at: string;
  updated_at: string;
}

export interface DealFollowUpInput {
  next_follow_up: string;
  remark?: string;
  status?: 'pending' | 'completed' | string;
}

export interface DealProposal {
  id: number;
  deal_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  title: string;
  amount: number;
  valid_till?: string | null;
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | string;
  details: string;
  created_at: string;
  updated_at: string;
}

export interface DealProposalInput {
  title: string;
  amount?: number;
  valid_till?: string | null;
  status?: 'draft' | 'sent' | 'accepted' | 'rejected' | string;
  details?: string;
}

export interface DealNote {
  id: number;
  deal_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  title: string;
  note_type: 'public' | 'private' | string;
  details: string;
  created_at: string;
  updated_at: string;
}

export interface DealNoteInput {
  title: string;
  note_type?: 'public' | 'private' | string;
  details?: string;
}

export interface DealHistoryItem {
  id: number;
  deal_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  action: string;
  details?: string | null;
  created_at: string;
}

export interface StickyNote {
  id: number;
  user_id: number;
  note: string;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface StickyNoteInput {
  note: string;
  color?: string;
}

export interface AppNotification {
  id: number;
  user_id: number;
  actor_id?: number | null;
  actor_name?: string | null;
  actor_avatar?: string | null;
  type: string;
  title: string;
  message: string;
  link?: string | null;
  entity_type?: string | null;
  entity_id?: number | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface LeadNote {
  id: number;
  lead_contact_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  title: string;
  note_type: 'public' | 'private' | string;
  details: string;
  created_at: string;
  updated_at: string;
}

export interface LeadNoteInput {
  title: string;
  note_type?: 'public' | 'private' | string;
  details?: string;
}

export interface LeadSource {
  id: number;
  name: string;
}

export interface NamedLookup {
  id: number;
  name: string;
  sort_order?: number;
}

export interface CountryLookup {
  id: number;
  name: string;
  dial_code?: string | null;
  sort_order?: number;
}

export interface CurrencyLookup {
  id: number;
  code: string;
  symbol: string;
  name: string;
  sort_order?: number;
}

export interface DealCategory {
  id: number;
  name: string;
}

export interface Pipeline {
  id: number;
  name: string;
  is_default: boolean;
}

export interface Stage {
  id: number;
  pipeline_id: number;
  name: string;
  color: string;
  sort_order: number;
}

export interface DashboardTotals {
  clients: number;
  employees: number;
  projects: number;
  dueInvoices: number;
  hoursLogged: number;
  pendingTasks: number;
  dealValue: number;
  pendingFollowUps: number;
  openDeals: number;
  leads: number;
  deals: number;
  wonDeals: number;
}

export interface DealsByStage {
  name: string;
  color: string;
  count: number;
  value: number;
}

export interface DashboardChartPoint {
  label: string;
  amount?: number;
  hours?: number;
}

export interface DashboardPendingTask {
  id: number;
  name: string;
  project_name?: string | null;
  due_date?: string | null;
  status_name?: string | null;
  status_color?: string | null;
  assignee_name?: string | null;
  assignee_avatar?: string | null;
}

export interface DashboardPendingFollowUp {
  id: number;
  next_follow_up: string;
  remark?: string | null;
  status?: string | null;
  deal_id: number;
  deal_name: string;
  user_name?: string | null;
  user_avatar?: string | null;
}

export interface DashboardUpcomingEvent {
  id: number;
  name: string;
  starts_at: string;
  ends_at?: string | null;
  status?: string | null;
  location?: string | null;
  client_name?: string | null;
  employee_name?: string | null;
}

export interface DashboardDueInvoice {
  id: number;
  invoice_no: string;
  due_date?: string | null;
  status?: string | null;
  amount: number;
  paid: number;
  unpaid: number;
  client_name?: string | null;
}

export interface DashboardRecentProject {
  id: number;
  name: string;
  status?: string | null;
  deadline?: string | null;
  progress?: number | null;
  client_name?: string | null;
}

export interface DashboardRecentClient {
  id: number;
  name: string;
  email?: string | null;
  status?: string | null;
  mobile?: string | null;
  created_at?: string;
}

export interface DashboardRecentLead {
  id: number;
  name: string;
  company_name?: string | null;
  email?: string | null;
  created_at?: string;
  source_name?: string | null;
  owner_name?: string | null;
}

export interface DashboardExpiringContract {
  id: number;
  contract_no: string;
  subject: string;
  end_date: string;
  amount: number;
  client_name?: string | null;
}

export interface DashboardStats {
  totals: DashboardTotals;
  dealsByStage: DealsByStage[];
  incomeByMonth: DashboardChartPoint[];
  timesheetByDay: DashboardChartPoint[];
  pendingTasks: DashboardPendingTask[];
  pendingFollowUps: DashboardPendingFollowUp[];
  upcomingEvents: DashboardUpcomingEvent[];
  dueInvoices: DashboardDueInvoice[];
  recentProjects: DashboardRecentProject[];
  recentClients: DashboardRecentClient[];
  recentLeads: DashboardRecentLead[];
  expiringContracts: DashboardExpiringContract[];
}

export interface ContractType {
  id: number;
  name: string;
}

export interface Contract {
  id: number;
  contract_no: string;
  subject: string;
  client_id?: number | null;
  client_name?: string | null;
  client_company?: string | null;
  client_avatar?: string | null;
  project_id?: number | null;
  project_name?: string | null;
  linked_project_name?: string | null;
  amount: number | string;
  currency: string;
  contract_type?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  without_due_date?: boolean;
  content?: string | null;
  client_mobile?: string | null;
  client_office_phone?: string | null;
  client_city?: string | null;
  client_state?: string | null;
  client_country?: string | null;
  client_postal_code?: string | null;
  client_alternate_address?: string | null;
  notes?: string | null;
  public_token?: string;
  company_signed: boolean;
  company_signed_at?: string | null;
  company_signature_url?: string | null;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContractInput {
  contract_no?: string;
  subject: string;
  client_id?: number | string | null;
  project_id?: number | string | null;
  project_name?: string;
  amount?: number | string;
  currency?: string;
  contract_type?: string;
  start_date?: string;
  end_date?: string;
  without_due_date?: boolean;
  content?: string;
  client_mobile?: string;
  client_office_phone?: string;
  client_city?: string;
  client_state?: string;
  client_country?: string;
  client_postal_code?: string;
  client_alternate_address?: string;
  notes?: string;
}

export interface ContractNumberPreview {
  prefix: string;
  suffix: string;
  full: string;
}

export interface ContractDiscussion {
  id: number;
  contract_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  message: string;
  created_at: string;
  updated_at: string;
}

export interface ContractFile {
  id: number;
  contract_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  file_name: string;
  file_url: string;
  file_size?: number | null;
  mime_type?: string | null;
  created_at: string;
}

export interface ContractFileInput {
  file_name: string;
  file_url: string;
  file_size?: number;
  mime_type?: string;
}

export interface ContractRenewal {
  id: number;
  contract_id: number;
  user_id?: number | null;
  user_name?: string | null;
  user_avatar?: string | null;
  user_designation?: string | null;
  start_date: string;
  end_date?: string | null;
  amount: number | string;
  currency: string;
  renew_date: string;
  created_at: string;
}

export interface ContractRenewalInput {
  start_date: string;
  end_date?: string;
  amount: number | string;
  currency?: string;
}

export interface ProjectMemberUser {
  id: number;
  name: string;
  avatar_url?: string | null;
  designation?: string | null;
  email?: string | null;
  hourly_rate?: number | string;
  is_admin?: boolean;
}

export interface ProjectLabel {
  id: number;
  name: string;
  color: string;
}

export interface ProjectCategory {
  id: number;
  name: string;
}

export interface ProjectDepartment {
  id: number;
  name: string;
}

export interface Project {
  id: number;
  client_id?: number | null;
  client_name?: string | null;
  client_company?: string | null;
  client_avatar?: string | null;
  category_id?: number | null;
  category_name?: string | null;
  code?: string | null;
  name: string;
  members?: string | null;
  member_users?: ProjectMemberUser[];
  labels?: ProjectLabel[];
  start_date?: string | null;
  deadline?: string | null;
  without_deadline?: boolean;
  status: string;
  progress: number;
  department?: string | null;
  summary?: string | null;
  notes?: string | null;
  public_gantt?: boolean;
  public_task_board?: boolean;
  task_approval?: boolean;
  is_public?: boolean;
  currency?: string;
  budget?: number | string;
  hours_estimate?: number | string | null;
  progress_calc?: string | null;
  allow_manual_time?: boolean;
  enable_miroboard?: boolean;
  notify_client?: boolean;
  file_url?: string | null;
  file_name?: string | null;
  is_pinned?: boolean;
  is_archived?: boolean;
  public_token?: string;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectInput {
  code?: string;
  name: string;
  client_id?: number | string | null;
  category_id?: number | string | null;
  department?: string;
  start_date?: string;
  deadline?: string;
  without_deadline?: boolean;
  status?: string;
  progress?: number | string;
  summary?: string;
  notes?: string;
  public_gantt?: boolean;
  public_task_board?: boolean;
  task_approval?: boolean;
  is_public?: boolean;
  currency?: string;
  budget?: number | string;
  hours_estimate?: number | string;
  progress_calc?: string;
  allow_manual_time?: boolean;
  enable_miroboard?: boolean;
  notify_client?: boolean;
  file_url?: string;
  file_name?: string;
  member_ids?: Array<number | string>;
  label_ids?: Array<number | string>;
}

export interface ProjectOverview {
  progress: number;
  start_date?: string | null;
  deadline?: string | null;
  without_deadline?: boolean;
  client?: {
    id: number;
    name?: string | null;
    company?: string | null;
    avatar_url?: string | null;
  } | null;
  budget: number;
  currency: string;
  hours_logged: string;
  hours_logged_minutes: number;
  hours_planned_minutes: number;
  earnings: number;
  expenses: number;
  profit: number;
  task_stats: Array<{ name: string; color: string; count: number }>;
  summary?: string | null;
  notes?: string | null;
}

export interface ProjectFile {
  id: number;
  project_id: number;
  file_name: string;
  file_url: string;
  file_size?: number | null;
  mime_type?: string | null;
  user_name?: string | null;
  user_avatar?: string | null;
  created_at: string;
}

export interface ProjectMilestone {
  id: number;
  project_id: number;
  title: string;
  due_date?: string | null;
  status: string;
  cost: number | string;
  created_at: string;
  updated_at: string;
}

export interface ProjectTaskStatus {
  id: number;
  project_id?: number | null;
  name: string;
  color: string;
  sort_order: number;
  is_system?: boolean;
}

export interface ProjectTask {
  id: number;
  project_id?: number | null;
  parent_task_id?: number | null;
  milestone_id?: number | null;
  milestone_title?: string | null;
  status_id?: number | null;
  status_name?: string | null;
  status_color?: string | null;
  category_id?: number | null;
  category_name?: string | null;
  code?: string | null;
  title: string;
  description?: string | null;
  priority: string;
  start_date?: string | null;
  due_date?: string | null;
  without_due_date?: boolean;
  completed_on?: string | null;
  estimated_minutes: number;
  logged_minutes: number;
  estimated_time_label?: string;
  hours_logged_label?: string;
  assigned_to?: number | null;
  assignee_name?: string | null;
  assignee_avatar?: string | null;
  project_name?: string | null;
  project_code?: string | null;
  client_id?: number | null;
  client_name?: string | null;
  client_company?: string | null;
  is_pinned?: boolean;
  timer_running?: boolean;
  is_private?: boolean;
  is_billable?: boolean;
  has_time_estimate?: boolean;
  is_dependent?: boolean;
  depends_on_task_id?: number | null;
  is_recurring?: boolean;
  repeat_interval?: number | null;
  repeat_unit?: string | null;
  repeat_cycles?: number | null;
  label?: string | null;
  files_count?: number;
  subtasks_count?: number;
  comments_count?: number;
  timesheets_count?: number;
  notes_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectTaskInput {
  title: string;
  description?: string;
  priority?: string;
  status_id?: number | string | null;
  status_name?: string;
  project_id?: number | string | null;
  category_id?: number | string | null;
  milestone_id?: number | string | null;
  start_date?: string;
  due_date?: string;
  without_due_date?: boolean;
  estimated_minutes?: number | string;
  logged_minutes?: number | string;
  assigned_to?: number | string | null;
  code?: string;
  is_private?: boolean;
  is_billable?: boolean;
  has_time_estimate?: boolean;
  is_dependent?: boolean;
  depends_on_task_id?: number | string | null;
  is_recurring?: boolean;
  repeat_interval?: number | string;
  repeat_unit?: string;
  repeat_cycles?: number | string | null;
  label?: string | null;
}

export interface TaskCategory {
  id: number;
  name: string;
}

export interface TaskFile {
  id: number;
  task_id: number;
  file_name: string;
  file_url: string;
  file_size?: number | null;
  mime_type?: string | null;
  user_name?: string | null;
  user_avatar?: string | null;
  created_at: string;
}

export interface TaskComment {
  id: number;
  task_id: number;
  message: string;
  user_name?: string | null;
  user_avatar?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskNote {
  id: number;
  task_id: number;
  note: string;
  user_name?: string | null;
  user_avatar?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskTimesheet {
  id: number;
  task_id: number;
  started_at: string;
  ended_at?: string | null;
  minutes: number;
  note?: string | null;
  is_running: boolean;
  duration_label?: string;
  user_name?: string | null;
  user_avatar?: string | null;
  created_at: string;
}

export interface TaskHistoryItem {
  id: number;
  task_id: number;
  action: string;
  details?: string | null;
  user_name?: string | null;
  user_avatar?: string | null;
  created_at: string;
}

export interface TaskSubTask {
  id: number;
  title: string;
  description?: string | null;
  start_date?: string | null;
  due_date?: string | null;
  assigned_to?: number | null;
  assignee_name?: string | null;
  assignee_avatar?: string | null;
  status_name?: string | null;
  status_color?: string | null;
  created_at: string;
}

export interface Proposal {
  id: number;
  proposal_no: string;
  title: string;
  lead_id?: number | null;
  deal_id?: number | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_mobile?: string | null;
  contact_office_phone?: string | null;
  contact_company?: string | null;
  contact_address?: string | null;
  contact_city?: string | null;
  contact_state?: string | null;
  contact_postal_code?: string | null;
  contact_country?: string | null;
  deal_name?: string | null;
  amount: number | string;
  currency: string;
  proposal_date: string;
  valid_till?: string | null;
  status: string;
  description?: string | null;
  calculate_tax?: string;
  require_signature?: boolean;
  discount_value?: number | string;
  discount_type?: 'percent' | 'fixed' | string;
  sub_total?: number | string;
  tax_total?: number | string;
  note_for_recipient?: string | null;
  terms?: string | null;
  items?: ProposalItem[];
  is_sent?: boolean;
  sent_at?: string | null;
  invoice_id?: number | null;
  public_token?: string;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProposalItem {
  id?: number;
  proposal_id?: number;
  product_id?: number | string | null;
  item_name: string;
  description?: string | null;
  quantity: number | string;
  unit_type?: string;
  unit_price: number | string;
  tax_id?: number | string | null;
  tax_percent?: number | string;
  tax_name?: string | null;
  amount?: number | string;
  file_name?: string | null;
  file_url?: string | null;
  sort_order?: number;
}

export interface ProposalInput {
  proposal_no?: string;
  title?: string;
  lead_id: number | string;
  deal_id: number | string;
  amount?: number | string;
  currency?: string;
  proposal_date?: string;
  valid_till: string;
  status?: string;
  description?: string;
  calculate_tax?: string;
  require_signature?: boolean;
  discount_value?: number | string;
  discount_type?: 'percent' | 'fixed' | string;
  note_for_recipient?: string;
  terms?: string;
  items?: ProposalItem[];
}

export interface ProposalNumberPreview {
  prefix: string;
  suffix: string;
  full: string;
}

export interface FinanceEstimate {
  id: number;
  estimate_no: string;
  title?: string | null;
  client_id?: number | null;
  project_id?: number | null;
  client_name?: string | null;
  client_email?: string | null;
  client_mobile?: string | null;
  client_office_phone?: string | null;
  client_company?: string | null;
  client_avatar?: string | null;
  client_address?: string | null;
  client_city?: string | null;
  client_state?: string | null;
  client_postal_code?: string | null;
  client_country?: string | null;
  project_name?: string | null;
  amount: number | string;
  currency: string;
  estimate_date: string;
  valid_till?: string | null;
  status: string;
  description?: string | null;
  calculate_tax?: string;
  discount_value?: number | string;
  discount_type?: 'percent' | 'fixed' | string;
  sub_total?: number | string;
  tax_total?: number | string;
  note_for_recipient?: string | null;
  terms?: string | null;
  items?: EstimateItem[];
  is_sent?: boolean;
  sent_at?: string | null;
  invoice_id?: number | null;
  public_token?: string;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EstimateItem {
  id?: number;
  estimate_id?: number;
  product_id?: number | string | null;
  item_name: string;
  description?: string | null;
  quantity: number | string;
  unit_type?: string;
  unit_price: number | string;
  tax_id?: number | string | null;
  tax_percent?: number | string;
  tax_name?: string | null;
  amount?: number | string;
  file_name?: string | null;
  file_url?: string | null;
  item_selected?: boolean;
  sort_order?: number;
}

export interface FinanceEstimateInput {
  estimate_no?: string;
  title?: string;
  client_id: number | string;
  project_id?: number | string | null;
  amount?: number | string;
  currency?: string;
  estimate_date?: string;
  valid_till: string;
  status?: string;
  description?: string;
  calculate_tax?: string;
  discount_value?: number | string;
  discount_type?: 'percent' | 'fixed' | string;
  note_for_recipient?: string;
  terms?: string;
  items?: EstimateItem[];
}

export interface EstimateNumberPreview {
  prefix: string;
  suffix: string;
  full: string;
}

export interface FinanceInvoice {
  id: number;
  invoice_no: string;
  code?: string | null;
  title?: string | null;
  client_id?: number | null;
  project_id?: number | null;
  estimate_id?: number | null;
  proposal_id?: number | null;
  client_name?: string | null;
  client_email?: string | null;
  client_mobile?: string | null;
  client_office_phone?: string | null;
  client_company?: string | null;
  client_avatar?: string | null;
  client_address?: string | null;
  client_city?: string | null;
  client_state?: string | null;
  client_postal_code?: string | null;
  client_country?: string | null;
  project_name?: string | null;
  project_code?: string | null;
  amount: number | string;
  paid?: number | string;
  unpaid?: number | string;
  currency: string;
  invoice_date: string;
  due_date?: string | null;
  status: string;
  calculate_tax?: string;
  discount_value?: number | string;
  discount_type?: 'percent' | 'fixed' | string;
  sub_total?: number | string;
  tax_total?: number | string;
  exchange_rate?: number | string;
  bank_account?: string | null;
  payment_details?: string | null;
  billing_address?: string | null;
  shipping_address?: string | null;
  generated_by?: string | null;
  note_for_recipient?: string | null;
  terms?: string | null;
  notes?: string | null;
  payment_received?: boolean;
  use_custom_reminder?: boolean;
  reminders_sent?: number;
  attachment_name?: string | null;
  attachment_url?: string | null;
  items?: InvoiceItem[];
  is_sent?: boolean;
  sent_at?: string | null;
  public_token?: string;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id?: number;
  invoice_id?: number;
  product_id?: number | string | null;
  item_name: string;
  description?: string | null;
  quantity: number | string;
  unit_type?: string;
  unit_price: number | string;
  tax_id?: number | string | null;
  tax_percent?: number | string;
  tax_name?: string | null;
  amount?: number | string;
  file_name?: string | null;
  file_url?: string | null;
  sort_order?: number;
}

export interface FinanceInvoiceInput {
  invoice_no?: string;
  code?: string;
  title?: string;
  client_id: number | string;
  project_id?: number | string | null;
  estimate_id?: number | string | null;
  amount?: number | string;
  paid?: number | string;
  currency?: string;
  invoice_date?: string;
  due_date?: string;
  status?: string;
  calculate_tax?: string;
  discount_value?: number | string;
  discount_type?: 'percent' | 'fixed' | string;
  exchange_rate?: number | string;
  bank_account?: string;
  payment_details?: string;
  billing_address?: string;
  shipping_address?: string;
  generated_by?: string;
  note_for_recipient?: string;
  terms?: string;
  notes?: string;
  payment_received?: boolean;
  use_custom_reminder?: boolean;
  attachment_name?: string | null;
  attachment_url?: string | null;
  items?: InvoiceItem[];
}

export interface InvoiceNumberPreview {
  prefix: string;
  suffix: string;
  full: string;
}

export interface TimelogPreviewItem {
  task_id: number;
  item_name: string;
  description: string;
  quantity: number;
  unit_type: string;
  unit_price: number;
  amount: number;
  total_minutes: number;
}

export interface TimelogPreview {
  project: {
    id: number;
    name: string;
    code?: string | null;
    client_id?: number | null;
    client_name?: string | null;
    client_company?: string | null;
  };
  from: string;
  to: string;
  items: TimelogPreviewItem[];
  total_minutes: number;
  total_hours: number;
}

export interface RecurringInvoice {
  id: number;
  code: string;
  client_id: number;
  project_id?: number | null;
  client_name?: string | null;
  client_company?: string | null;
  client_avatar?: string | null;
  project_name?: string | null;
  currency: string;
  calculate_tax?: string;
  bank_account?: string | null;
  client_can_stop?: boolean;
  show_shipping_address?: boolean;
  enable_auto_pay?: boolean;
  billing_frequency: string;
  start_date: string;
  immediate_start?: boolean;
  total_count?: number | null;
  next_invoice_date?: string | null;
  status: string;
  discount_value?: number | string;
  discount_type?: string;
  sub_total?: number | string;
  tax_total?: number | string;
  amount: number | string;
  billing_address?: string | null;
  shipping_address?: string | null;
  note_for_recipient?: string | null;
  terms?: string | null;
  invoices_generated?: number;
  items?: InvoiceItem[];
  created_at: string;
  updated_at: string;
}

export interface RecurringInvoiceInput {
  code?: string;
  client_id: number | string;
  project_id?: number | string | null;
  currency?: string;
  calculate_tax?: string;
  bank_account?: string;
  client_can_stop?: boolean;
  show_shipping_address?: boolean;
  enable_auto_pay?: boolean;
  billing_frequency: string;
  start_date: string;
  immediate_start?: boolean;
  total_count?: number | string | null;
  status?: string;
  discount_value?: number | string;
  discount_type?: string;
  billing_address?: string;
  shipping_address?: string;
  note_for_recipient?: string;
  terms?: string;
  items?: InvoiceItem[];
}

export interface FinancePayment {
  id: number;
  code?: string | null;
  client_id?: number | null;
  project_id?: number | null;
  invoice_id?: number | null;
  client_name?: string | null;
  client_company?: string | null;
  client_avatar?: string | null;
  project_name?: string | null;
  project_code?: string | null;
  invoice_no?: string | null;
  invoice_amount?: number | string | null;
  invoice_paid?: number | string | null;
  invoice_unpaid?: number | string | null;
  order_no?: string | null;
  amount: number | string;
  currency: string;
  exchange_rate?: number | string;
  paid_on: string;
  transaction_id?: string | null;
  payment_gateway?: string | null;
  bank_account?: string | null;
  receipt_name?: string | null;
  receipt_url?: string | null;
  remark?: string | null;
  status: string;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinancePaymentInput {
  code?: string;
  client_id?: number | string | null;
  project_id?: number | string | null;
  invoice_id?: number | string | null;
  order_no?: string;
  amount: number | string;
  currency?: string;
  exchange_rate?: number | string;
  paid_on?: string;
  transaction_id?: string;
  payment_gateway?: string;
  bank_account?: string;
  receipt_name?: string | null;
  receipt_url?: string | null;
  remark?: string;
  status?: string;
}

export interface ExpenseCategory {
  id: number;
  name: string;
  created_at?: string;
}

export interface FinanceExpense {
  id: number;
  item_name: string;
  currency: string;
  exchange_rate?: number | string;
  price: number | string;
  purchase_date: string;
  employee_id?: number | null;
  employee_name?: string | null;
  employee_designation?: string | null;
  employee_avatar?: string | null;
  project_id?: number | null;
  project_name?: string | null;
  project_code?: string | null;
  category_id?: number | null;
  category_name?: string | null;
  purchased_from?: string | null;
  bank_account?: string | null;
  description?: string | null;
  bill_name?: string | null;
  bill_url?: string | null;
  status: string;
  approved_by?: number | null;
  approved_by_name?: string | null;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceExpenseInput {
  item_name: string;
  currency?: string;
  exchange_rate?: number | string;
  price: number | string;
  purchase_date: string;
  employee_id?: number | string | null;
  project_id?: number | string | null;
  category_id?: number | string | null;
  purchased_from?: string;
  bank_account?: string;
  description?: string;
  bill_name?: string | null;
  bill_url?: string | null;
  status?: string;
}

export interface BankAccount {
  id: number;
  type: 'bank' | 'cash' | string;
  bank_name: string;
  sort_code?: string | null;
  account_holder_name: string;
  account_number?: string | null;
  account_type?: string | null;
  currency: string;
  contact_number?: string | null;
  opening_balance: number | string;
  balance: number | string;
  status: string;
  logo_name?: string | null;
  logo_url?: string | null;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
  transactions?: BankTransaction[];
  chart?: BankChartPoint[];
}

export interface BankAccountInput {
  type: 'bank' | 'cash' | string;
  bank_name: string;
  sort_code?: string;
  account_holder_name: string;
  account_number?: string;
  account_type?: string;
  currency?: string;
  contact_number?: string;
  opening_balance?: number | string;
  status?: string;
  logo_name?: string | null;
  logo_url?: string | null;
}

export interface BankTransaction {
  id: number;
  bank_account_id: number;
  related_account_id?: number | null;
  related_account_name?: string | null;
  related_holder_name?: string | null;
  txn_type: 'credit' | 'debit' | string;
  txn_kind: string;
  amount: number | string;
  balance_after: number | string;
  title?: string | null;
  memo?: string | null;
  exchange_rate?: number | string;
  transaction_date: string;
  created_at: string;
}

export interface BankChartPoint {
  month_label: string;
  month_start?: string;
  credit: number | string;
  debit: number | string;
}

export interface FinanceCreditNote {
  id: number;
  credit_note_no: string;
  invoice_id?: number | null;
  invoice_no?: string | null;
  client_id?: number | null;
  client_name?: string | null;
  client_company?: string | null;
  client_avatar?: string | null;
  name?: string | null;
  total: number | string;
  currency: string;
  credit_note_date: string;
  status: string;
  reason?: string | null;
  note?: string | null;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceCreditNoteInput {
  credit_note_no?: string;
  invoice_id?: number | string | null;
  client_id?: number | string | null;
  name?: string;
  total: number | string;
  currency?: string;
  credit_note_date?: string;
  status?: string;
  reason?: string;
  note?: string;
}

export interface CreditNoteNumberPreview {
  prefix: string;
  suffix: string;
  full: string;
}

export interface CrmEvent {
  id: number;
  name: string;
  label_color: string;
  location?: string | null;
  description?: string | null;
  starts_at: string;
  ends_at: string;
  department_id?: number | null;
  department_name?: string | null;
  employee_id?: number | null;
  employee_name?: string | null;
  employee_avatar?: string | null;
  client_id?: number | null;
  client_name?: string | null;
  client_company?: string | null;
  client_avatar?: string | null;
  host_id?: number | null;
  host_name?: string | null;
  status: string;
  status_note?: string | null;
  send_reminder?: boolean;
  event_link?: string | null;
  file_name?: string | null;
  file_url?: string | null;
  is_recurring?: boolean;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrmEventInput {
  name: string;
  label_color?: string;
  location: string;
  description?: string;
  starts_at: string;
  ends_at: string;
  department_id?: number | string | null;
  employee_id: number | string;
  client_id: number | string;
  host_id?: number | string | null;
  status?: string;
  status_note?: string | null;
  send_reminder?: boolean;
  event_link?: string;
  file_name?: string | null;
  file_url?: string | null;
  is_recurring?: boolean;
}

export interface FinanceReportKpis {
  totalEarnings: number;
  totalInvoices: number;
  pendingAmount: number;
  avgDailyReceipt: number;
  openInvoices: number;
  dayCount: number;
}

export interface FinanceReportSeriesPoint {
  date: string;
  label: string;
  earnings: number;
}

export interface FinanceReportProjectSlice {
  projectId: number | null;
  project: string;
  amount: number;
  color: string;
}

export interface FinanceReportMonthPoint {
  month: number;
  label: string;
  amount: number;
}

export interface FinanceReportClientBar {
  clientId: number | null;
  client: string;
  amount: number;
}

export interface FinanceReportTxn {
  id: number;
  paid_on: string | null;
  amount: number;
  currency: string;
  amount_usd: number;
  status: string;
  invoice_id: number | null;
  invoice_no: string | null;
  project_name: string | null;
  client_name: string | null;
}

export interface FinanceReport {
  range: { from: string; to: string };
  kpis: FinanceReportKpis;
  timeSeries: FinanceReportSeriesPoint[];
  byProject: FinanceReportProjectSlice[];
  monthlyComparison: {
    currentYearLabel: string;
    previousYearLabel: string;
    currentYear: FinanceReportMonthPoint[];
    previousYear: FinanceReportMonthPoint[];
  };
  topClients: FinanceReportClientBar[];
  transactionLog: FinanceReportTxn[];
}

export interface ExpenseReportKpis {
  totalExpenses: number;
  expenseCount: number;
}

export interface ExpenseReportSeriesPoint {
  date: string;
  label: string;
  amount: number;
}

export interface ExpenseReportCategorySlice {
  categoryId: number | null;
  category: string;
  amount: number;
  count: number;
  color: string;
}

export interface ExpenseReportRow {
  id: number;
  item_name: string;
  currency: string;
  exchange_rate: number;
  price: number;
  price_usd: number;
  purchase_date: string | null;
  purchased_from: string | null;
  bank_account: string | null;
  bill_name: string | null;
  bill_url: string | null;
  status: string;
  employee_id: number | null;
  employee_name: string | null;
  employee_designation: string | null;
  employee_avatar: string | null;
  project_id: number | null;
  project_name: string | null;
  category_id: number | null;
  category_name: string | null;
}

export interface ExpenseReport {
  range: { from: string; to: string };
  kpis: ExpenseReportKpis;
  timeSeries: ExpenseReportSeriesPoint[];
  byCategory: ExpenseReportCategorySlice[];
  expenses: ExpenseReportRow[];
}

export interface DealReportAgentRow {
  agent_id: number;
  agent_name: string;
  agent_avatar?: string | null;
  agent_designation?: string | null;
  total_deals: number;
  won_deals: number;
  lost_deals: number;
  total_amount: number;
  converted_amount: number;
  total_follow_ups: number;
  pending_follow_ups: number;
}

export interface DealReportMonthRow {
  month: number;
  label: string;
  deals_to_close: number;
  total_value: number;
  avg_value: number;
  won_deals: number;
  won_value: number;
  lost_deals: number;
  lost_value: number;
  other_deals: number;
  other_value: number;
}

export interface DealReportStageSeries {
  stage_id: number;
  stage_name: string;
  color: string;
  points: { month: number; label: string; value: number }[];
}

export interface DealReport {
  tab?: string;
  range: { from: string; to: string };
  year: number;
  agents: DealReportAgentRow[];
  monthly: DealReportMonthRow[];
  stages: { stage_id: number; stage_name: string; color: string }[];
  stageSeries: DealReportStageSeries[];
}

export interface CompanySettings {
  id: number;
  company_name: string;
  company_email: string;
  company_phone: string;
  company_website?: string | null;
  updated_at?: string;
}

export interface CompanySettingsInput {
  company_name: string;
  company_email: string;
  company_phone: string;
  company_website?: string | null;
}

export interface BusinessAddress {
  id: number;
  location: string;
  address: string;
  country?: string | null;
  tax_name?: string | null;
  tax_number?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface BusinessAddressInput {
  location: string;
  address: string;
  country?: string | null;
  tax_name?: string | null;
  tax_number?: string | null;
  latitude?: string | null;
  longitude?: string | null;
  is_default?: boolean;
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: string;
  designation?: string | null;
  avatar_url?: string | null;
  salutation?: string | null;
  mobile?: string | null;
  country?: string | null;
  gender?: string | null;
  language?: string | null;
  email_notifications: boolean;
  google_calendar: boolean;
  updated_at?: string;
}

export interface UserProfileInput {
  name: string;
  email: string;
  password?: string;
  salutation?: string | null;
  mobile?: string | null;
  country?: string | null;
  gender?: string | null;
  language?: string | null;
  avatar_url?: string | null;
  email_notifications?: boolean;
  google_calendar?: boolean;
}

export interface EmergencyContact {
  id: number;
  user_id: number;
  name: string;
  email?: string | null;
  mobile: string;
  relationship: string;
  address?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmergencyContactInput {
  name: string;
  email?: string | null;
  mobile: string;
  relationship: string;
  address?: string | null;
}

export interface ProfileDocument {
  id: number;
  user_id: number;
  file_name: string;
  file_url: string;
  file_size?: number | null;
  mime_type?: string | null;
  created_at: string;
}

export interface ProfileDocumentInput {
  file_name: string;
  file_url: string;
  file_size?: number | null;
  mime_type?: string | null;
}

export interface ProductCategory {
  id: number;
  name: string;
}

export interface ProductSubCategory {
  id: number;
  category_id?: number | null;
  name: string;
}

export interface Tax {
  id: number;
  name: string;
  rate_percent: number | string;
}

export interface Product {
  id: number;
  name: string;
  price: number | string;
  category_id?: number | null;
  category_name?: string | null;
  sub_category_id?: number | null;
  sub_category_name?: string | null;
  tax_id?: number | null;
  tax_name?: string | null;
  tax_rate?: number | string | null;
  hsn_sac?: string | null;
  unit_type: string;
  client_can_purchase?: boolean;
  downloadable?: boolean;
  sku?: string | null;
  description?: string | null;
  file_name?: string | null;
  file_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductInput {
  name: string;
  price: number | string;
  category_id?: number | string | null;
  sub_category_id?: number | string | null;
  tax_id?: number | string | null;
  hsn_sac?: string;
  unit_type?: string;
  client_can_purchase?: boolean;
  downloadable?: boolean;
  sku?: string;
  description?: string;
  file_name?: string | null;
  file_url?: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}
