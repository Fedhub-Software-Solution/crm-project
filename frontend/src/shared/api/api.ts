import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import { clearCredentials, type AuthState } from '../../features/auth/authSlice';
import type {
  Client,
  ClientInput,
  ClientCategory,
  ClientSubCategory,
  ClientStats,
  ClientProject,
  ClientInvoice,
  ClientEstimate,
  ClientCreditNote,
  ClientPayment,
  ClientContactRecord,
  ClientDocument,
  ClientNote,
  ClientTicket,
  ClientOrder,
  DashboardStats,
  Deal,
  DealInput,
  Lead,
  LeadInput,
  LeadSource,
  NamedLookup,
  CountryLookup,
  CurrencyLookup,
  DealCategory,
  LoginRequest,
  LoginResponse,
  Pipeline,
  Stage,
  StickyNote,
  StickyNoteInput,
  LeadNote,
  LeadNoteInput,
  DealFile,
  DealFileInput,
  DealFollowUp,
  DealFollowUpInput,
  DealProposal,
  DealProposalInput,
  DealNote,
  DealNoteInput,
  DealHistoryItem,
  Contract,
  ContractInput,
  ContractType,
  ContractNumberPreview,
  ContractDiscussion,
  ContractFile,
  ContractFileInput,
  ContractRenewal,
  ContractRenewalInput,
  Project,
  ProjectInput,
  ProjectCategory,
  ProjectLabel,
  ProjectDepartment,
  ProjectOverview,
  ProjectFile,
  ProjectMilestone,
  ProjectTaskStatus,
  ProjectTask,
  ProjectTaskInput,
  TaskCategory,
  TaskFile,
  TaskComment,
  TaskNote,
  TaskTimesheet,
  TaskHistoryItem,
  TaskSubTask,
  Proposal,
  ProposalInput,
  ProposalNumberPreview,
  FinanceEstimate,
  FinanceEstimateInput,
  EstimateNumberPreview,
  FinanceInvoice,
  FinanceInvoiceInput,
  InvoiceNumberPreview,
  TimelogPreview,
  RecurringInvoice,
  RecurringInvoiceInput,
  FinancePayment,
  FinancePaymentInput,
  FinanceExpense,
  FinanceExpenseInput,
  ExpenseCategory,
  BankAccount,
  BankAccountInput,
  FinanceCreditNote,
  FinanceCreditNoteInput,
  CreditNoteNumberPreview,
  CrmEvent,
  CrmEventInput,
  FinanceReport,
  ExpenseReport,
  DealReport,
  CompanySettings,
  CompanySettingsInput,
  BusinessAddress,
  BusinessAddressInput,
  UserProfile,
  ManagedUser,
  ManagedUserInput,
  UserProfileInput,
  EmergencyContact,
  EmergencyContactInput,
  ProfileDocument,
  ProfileDocumentInput,
  Product,
  ProductInput,
  ProductCategory,
  ProductSubCategory,
  Tax,
  ProjectMemberUser,
  User,
  AppNotification,
} from '../types';

type Id = number | string;
type WithId<T> = { id: Id } & Partial<T>;

const apiBaseUrl = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiBaseUrl,
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as { auth: AuthState }).auth.token;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return headers;
  },
});

// Force logout when the token is missing/expired/invalid.
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  apiCtx,
  extraOptions
) => {
  const result = await rawBaseQuery(args, apiCtx, extraOptions);
  const isLoginCall = typeof args === 'object' && args?.url === '/auth/login';
  if (result.error?.status === 401 && !isLoginCall) {
    apiCtx.dispatch(clearCredentials());
  }
  return result;
};

export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Client', 'ClientModule', 'Lead', 'Deal', 'Contract', 'ContractDiscussion', 'ContractFile', 'ContractRenewal', 'Project', 'ProjectLookup', 'ProjectMember', 'ProjectFile', 'ProjectMilestone', 'ProjectTask', 'ProjectTaskStatus', 'Task', 'TaskLookup', 'TaskFile', 'TaskSubTask', 'TaskComment', 'TaskNote', 'TaskTimesheet', 'TaskHistory', 'Proposal', 'Estimate', 'Invoice', 'RecurringInvoice', 'Payment', 'Expense', 'ExpenseCategory', 'BankAccount', 'CreditNote', 'Event', 'FinanceReport', 'ExpenseReport', 'DealReport', 'CompanySettings', 'BusinessAddress', 'UserProfile', 'ManagedUser', 'EmergencyContact', 'ProfileDocument', 'Product', 'ProductLookup', 'Lookup', 'Dashboard', 'StickyNote', 'Notification', 'LeadNote', 'DealFile', 'DealFollowUp', 'DealProposal', 'DealNote', 'DealHistory'],
  endpoints: (builder) => ({
    // ---- Auth ----
    login: builder.mutation<LoginResponse, LoginRequest>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    logout: builder.mutation<{ message: string }, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),
    getMe: builder.query<User, void>({
      query: () => '/auth/me',
    }),

    // ---- Dashboard ----
    getDashboardStats: builder.query<DashboardStats, void>({
      query: () => '/dashboard/stats',
      providesTags: ['Dashboard'],
    }),

    // ---- Clients ----
    getClients: builder.query<
      Client[],
      { search?: string; status?: string; from?: string; to?: string; category?: string; sub_category?: string }
    >({
      query: (params = {}) => {
        const cleaned = Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
        );
        return { url: '/clients', params: cleaned };
      },
      providesTags: ['Client'],
    }),
    getClient: builder.query<Client, Id>({
      query: (id) => `/clients/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Client', id }],
    }),
    createClient: builder.mutation<Client, ClientInput>({
      query: (body) => ({ url: '/clients', method: 'POST', body }),
      invalidatesTags: ['Client', 'Dashboard'],
    }),
    updateClient: builder.mutation<Client, WithId<ClientInput>>({
      query: ({ id, ...body }) => ({ url: `/clients/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Client'],
    }),
    deleteClient: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/clients/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Client', 'Dashboard'],
    }),

    getClientStats: builder.query<ClientStats, Id>({
      query: (clientId) => `/clients/${clientId}/stats`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    getClientChartSummary: builder.query<{ projects: { status: string; count: number }[]; invoices: { status: string; count: number }[] }, Id>({
      query: (clientId) => `/clients/${clientId}/chart-summary`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),

    getClientProjects: builder.query<ClientProject[], Id>({
      query: (clientId) => `/clients/${clientId}/projects`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientProject: builder.mutation<
      ClientProject,
      { clientId: Id } & Partial<ClientProject> & { member_ids?: number[] }
    >({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/projects`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }, 'Client', 'Project'],
    }),
    updateClientProject: builder.mutation<
      ClientProject,
      { clientId: Id; id: Id } & Partial<ClientProject> & { member_ids?: number[] }
    >({
      query: ({ clientId, id, ...body }) => ({ url: `/clients/${clientId}/projects/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }, 'Project'],
    }),
    deleteClientProject: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/projects/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }, 'Client', 'Project'],
    }),

    getClientInvoices: builder.query<ClientInvoice[], { clientId: Id; status?: string; search?: string }>({
      query: ({ clientId, ...params }) => ({ url: `/clients/${clientId}/invoices`, params }),
      providesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    createClientInvoice: builder.mutation<ClientInvoice, { clientId: Id } & Partial<ClientInvoice>>({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/invoices`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }, 'Client'],
    }),
    deleteClientInvoice: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/invoices/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }, 'Client'],
    }),

    getClientEstimates: builder.query<ClientEstimate[], Id>({
      query: (clientId) => `/clients/${clientId}/estimates`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientEstimate: builder.mutation<ClientEstimate, { clientId: Id } & Partial<ClientEstimate>>({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/estimates`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    deleteClientEstimate: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/estimates/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),

    getClientCreditNotes: builder.query<ClientCreditNote[], Id>({
      query: (clientId) => `/clients/${clientId}/credit-notes`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientCreditNote: builder.mutation<ClientCreditNote, { clientId: Id } & Partial<ClientCreditNote>>({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/credit-notes`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    deleteClientCreditNote: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/credit-notes/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),

    getClientPayments: builder.query<ClientPayment[], Id>({
      query: (clientId) => `/clients/${clientId}/payments`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientPayment: builder.mutation<ClientPayment, { clientId: Id } & Partial<ClientPayment>>({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/payments`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }, 'Client'],
    }),
    deleteClientPayment: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/payments/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }, 'Client'],
    }),

    getClientContacts: builder.query<ClientContactRecord[], Id>({
      query: (clientId) => `/clients/${clientId}/contacts`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientContact: builder.mutation<
      ClientContactRecord,
      { clientId: Id; password?: string } & Partial<ClientContactRecord>
    >({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/contacts`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    updateClientContact: builder.mutation<
      ClientContactRecord,
      { clientId: Id; id: Id; password?: string } & Partial<ClientContactRecord>
    >({
      query: ({ clientId, id, ...body }) => ({ url: `/clients/${clientId}/contacts/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    deleteClientContact: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/contacts/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),

    getClientDocuments: builder.query<ClientDocument[], Id>({
      query: (clientId) => `/clients/${clientId}/documents`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientDocument: builder.mutation<ClientDocument, { clientId: Id; file_name: string; file_url: string; file_size?: number; mime_type?: string }>({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/documents`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    deleteClientDocument: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/documents/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),

    getClientNotes: builder.query<ClientNote[], Id>({
      query: (clientId) => `/clients/${clientId}/notes`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientNote: builder.mutation<ClientNote, { clientId: Id; title: string; note_type?: string; details?: string }>({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/notes`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    updateClientNote: builder.mutation<ClientNote, { clientId: Id; id: Id; title: string; note_type?: string; details?: string }>({
      query: ({ clientId, id, ...body }) => ({ url: `/clients/${clientId}/notes/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    deleteClientNote: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/notes/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),

    getClientTickets: builder.query<ClientTicket[], Id>({
      query: (clientId) => `/clients/${clientId}/tickets`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientTicket: builder.mutation<ClientTicket, { clientId: Id; subject: string; status?: string; priority?: string }>({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/tickets`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    deleteClientTicket: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/tickets/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),

    getClientOrders: builder.query<ClientOrder[], Id>({
      query: (clientId) => `/clients/${clientId}/orders`,
      providesTags: (_r, _e, clientId) => [{ type: 'ClientModule', id: clientId }],
    }),
    createClientOrder: builder.mutation<ClientOrder, { clientId: Id; order_no: string; total?: number; status?: string }>({
      query: ({ clientId, ...body }) => ({ url: `/clients/${clientId}/orders`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),
    deleteClientOrder: builder.mutation<{ message?: string }, { clientId: Id; id: Id }>({
      query: ({ clientId, id }) => ({ url: `/clients/${clientId}/orders/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ClientModule', id: arg.clientId }],
    }),

    // ---- Leads ----
    getLeads: builder.query<Lead[], {
      search?: string;
      from?: string;
      to?: string;
      lead_source_id?: string | number;
    }>({
      query: (params = {}) => {
        const cleaned = Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
        );
        return { url: '/leads', params: cleaned };
      },
      providesTags: ['Lead'],
    }),
    getLead: builder.query<Lead, Id>({
      query: (id) => `/leads/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Lead', id }],
    }),
    createLead: builder.mutation<Lead, LeadInput>({
      query: (body) => ({ url: '/leads', method: 'POST', body }),
      invalidatesTags: ['Lead', 'Dashboard'],
    }),
    updateLead: builder.mutation<Lead, WithId<LeadInput>>({
      query: ({ id, ...body }) => ({ url: `/leads/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Lead', id: arg.id }, 'Lead', 'Dashboard'],
    }),
    deleteLead: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/leads/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Lead', 'Dashboard'],
    }),
    convertLeadToClient: builder.mutation<Client, Id>({
      query: (id) => ({ url: `/leads/${id}/convert-to-client`, method: 'POST' }),
      invalidatesTags: ['Client', 'Dashboard'],
    }),
    getLeadNotes: builder.query<LeadNote[], Id>({
      query: (id) => `/leads/${id}/notes`,
      providesTags: (_r, _e, id) => [{ type: 'LeadNote', id }],
    }),
    getLeadNote: builder.query<LeadNote, { leadId: Id; id: Id }>({
      query: ({ leadId, id }) => `/leads/${leadId}/notes/${id}`,
      providesTags: (_r, _e, arg) => [{ type: 'LeadNote', id: arg.leadId }],
    }),
    createLeadNote: builder.mutation<LeadNote, { leadId: Id } & LeadNoteInput>({
      query: ({ leadId, ...body }) => ({ url: `/leads/${leadId}/notes`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'LeadNote', id: arg.leadId }],
    }),
    updateLeadNote: builder.mutation<LeadNote, { leadId: Id; id: Id } & LeadNoteInput>({
      query: ({ leadId, id, ...body }) => ({
        url: `/leads/${leadId}/notes/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'LeadNote', id: arg.leadId }],
    }),
    deleteLeadNote: builder.mutation<{ message?: string }, { leadId: Id; id: Id }>({
      query: ({ leadId, id }) => ({ url: `/leads/${leadId}/notes/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'LeadNote', id: arg.leadId }],
    }),

    // ---- Deals ----
    getDeals: builder.query<
      Deal[],
      {
        search?: string;
        lead_contact_id?: Id;
        pipeline_id?: Id | 'all';
        from?: string;
        to?: string;
        category?: string;
        products?: string;
        stage_id?: Id | 'all';
      }
    >({
      query: (params = {}) => {
        const cleaned = Object.fromEntries(
          Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all')
        );
        return { url: '/deals', params: cleaned };
      },
      providesTags: ['Deal'],
    }),
    getDeal: builder.query<Deal, Id>({
      query: (id) => `/deals/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Deal', id }],
    }),
    createDeal: builder.mutation<Deal, DealInput>({
      query: (body) => ({ url: '/deals', method: 'POST', body }),
      invalidatesTags: ['Deal', 'Dashboard'],
    }),
    updateDeal: builder.mutation<Deal, WithId<DealInput>>({
      query: ({ id, ...body }) => ({ url: `/deals/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Deal', id: arg.id }, { type: 'DealHistory', id: arg.id }, 'Deal', 'Dashboard'],
    }),
    updateDealStage: builder.mutation<Deal, { id: Id; stage_id: Id }>({
      query: ({ id, stage_id }) => ({ url: `/deals/${id}/stage`, method: 'PATCH', body: { stage_id } }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Deal', id: arg.id }, { type: 'DealHistory', id: arg.id }, 'Deal', 'Dashboard'],
    }),
    deleteDeal: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/deals/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Deal', 'Dashboard'],
    }),

    // ---- Contracts ----
    getContracts: builder.query<
      Contract[],
      {
        search?: string;
        from?: string;
        to?: string;
        client_id?: Id | 'all';
        contract_type?: string;
      }
    >({
      query: (params = {}) => ({ url: '/contracts', params }),
      providesTags: ['Contract'],
    }),
    getContract: builder.query<Contract, Id>({
      query: (id) => `/contracts/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Contract', id }],
    }),
    createContract: builder.mutation<Contract, ContractInput>({
      query: (body) => ({ url: '/contracts', method: 'POST', body }),
      invalidatesTags: ['Contract'],
    }),
    updateContract: builder.mutation<Contract, WithId<ContractInput>>({
      query: ({ id, ...body }) => ({ url: `/contracts/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Contract', id: arg.id }, 'Contract'],
    }),
    deleteContract: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/contracts/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Contract'],
    }),
    copyContract: builder.mutation<Contract, Id>({
      query: (id) => ({ url: `/contracts/${id}/copy`, method: 'POST' }),
      invalidatesTags: ['Contract'],
    }),
    signContract: builder.mutation<Contract, { id: Id; signature_url: string }>({
      query: ({ id, signature_url }) => ({
        url: `/contracts/${id}/sign`,
        method: 'PATCH',
        body: { signature_url },
      }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Contract', id: arg.id }, 'Contract'],
    }),
    getContractTypes: builder.query<ContractType[], void>({
      query: () => '/contracts/types',
      providesTags: ['Lookup'],
    }),
    getNextContractNumber: builder.query<ContractNumberPreview, void>({
      query: () => '/contracts/next-number',
    }),
    createContractType: builder.mutation<ContractType, { name: string }>({
      query: (body) => ({ url: '/contracts/types', method: 'POST', body }),
      invalidatesTags: ['Lookup'],
    }),

    getContractDiscussions: builder.query<ContractDiscussion[], Id>({
      query: (contractId) => `/contracts/${contractId}/discussions`,
      providesTags: (_r, _e, contractId) => [{ type: 'ContractDiscussion', id: contractId }],
    }),
    createContractDiscussion: builder.mutation<ContractDiscussion, { contractId: Id; message: string }>({
      query: ({ contractId, ...body }) => ({ url: `/contracts/${contractId}/discussions`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ContractDiscussion', id: arg.contractId }],
    }),
    updateContractDiscussion: builder.mutation<ContractDiscussion, { contractId: Id; id: Id; message: string }>({
      query: ({ contractId, id, ...body }) => ({ url: `/contracts/${contractId}/discussions/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ContractDiscussion', id: arg.contractId }],
    }),
    deleteContractDiscussion: builder.mutation<{ message?: string }, { contractId: Id; id: Id }>({
      query: ({ contractId, id }) => ({ url: `/contracts/${contractId}/discussions/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ContractDiscussion', id: arg.contractId }],
    }),

    getContractFiles: builder.query<ContractFile[], Id>({
      query: (contractId) => `/contracts/${contractId}/files`,
      providesTags: (_r, _e, contractId) => [{ type: 'ContractFile', id: contractId }],
    }),
    createContractFile: builder.mutation<ContractFile, { contractId: Id } & ContractFileInput>({
      query: ({ contractId, ...body }) => ({ url: `/contracts/${contractId}/files`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ContractFile', id: arg.contractId }],
    }),
    deleteContractFile: builder.mutation<{ message?: string }, { contractId: Id; id: Id }>({
      query: ({ contractId, id }) => ({ url: `/contracts/${contractId}/files/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ContractFile', id: arg.contractId }],
    }),

    getContractRenewals: builder.query<ContractRenewal[], Id>({
      query: (contractId) => `/contracts/${contractId}/renewals`,
      providesTags: (_r, _e, contractId) => [{ type: 'ContractRenewal', id: contractId }],
    }),
    createContractRenewal: builder.mutation<ContractRenewal, { contractId: Id } & ContractRenewalInput>({
      query: ({ contractId, ...body }) => ({ url: `/contracts/${contractId}/renewals`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'ContractRenewal', id: arg.contractId },
        { type: 'Contract', id: arg.contractId },
        'Contract',
      ],
    }),
    deleteContractRenewal: builder.mutation<{ message?: string }, { contractId: Id; id: Id }>({
      query: ({ contractId, id }) => ({ url: `/contracts/${contractId}/renewals/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ContractRenewal', id: arg.contractId }],
    }),

    getProjects: builder.query<Project[], {
      search?: string;
      status?: string;
      progress?: string;
      from?: string;
      to?: string;
      client_id?: string | number;
      archived?: string;
    } | void>({
      query: (params) => ({ url: '/projects', params: params || undefined }),
      providesTags: ['Project'],
    }),
    getProject: builder.query<Project, Id>({
      query: (id) => `/projects/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Project', id }],
    }),
    createProject: builder.mutation<Project, ProjectInput>({
      query: (body) => ({ url: '/projects', method: 'POST', body }),
      invalidatesTags: ['Project', 'ClientModule', 'Dashboard'],
    }),
    updateProject: builder.mutation<Project, WithId<ProjectInput>>({
      query: ({ id, ...body }) => ({ url: `/projects/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Project', id: arg.id }, 'Project', 'ClientModule', 'Dashboard'],
    }),
    deleteProject: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/projects/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Project', 'ClientModule', 'Dashboard'],
    }),
    duplicateProject: builder.mutation<Project, Id>({
      query: (id) => ({ url: `/projects/${id}/duplicate`, method: 'POST' }),
      invalidatesTags: ['Project'],
    }),
    pinProject: builder.mutation<Project, Id>({
      query: (id) => ({ url: `/projects/${id}/pin`, method: 'PATCH' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Project', id }, 'Project'],
    }),
    archiveProject: builder.mutation<Project, Id>({
      query: (id) => ({ url: `/projects/${id}/archive`, method: 'PATCH' }),
      invalidatesTags: ['Project'],
    }),
    getProjectCategories: builder.query<ProjectCategory[], void>({
      query: () => '/projects/categories',
      providesTags: ['ProjectLookup'],
    }),
    createProjectCategory: builder.mutation<ProjectCategory, { name: string }>({
      query: (body) => ({ url: '/projects/categories', method: 'POST', body }),
      invalidatesTags: ['ProjectLookup'],
    }),
    getProjectLabels: builder.query<ProjectLabel[], void>({
      query: () => '/projects/labels',
      providesTags: ['ProjectLookup'],
    }),
    createProjectLabel: builder.mutation<ProjectLabel, { name: string; color?: string }>({
      query: (body) => ({ url: '/projects/labels', method: 'POST', body }),
      invalidatesTags: ['ProjectLookup'],
    }),
    getProjectDepartments: builder.query<ProjectDepartment[], void>({
      query: () => '/projects/departments',
      providesTags: ['ProjectLookup'],
    }),

    getProjectOverview: builder.query<ProjectOverview, Id>({
      query: (id) => `/projects/${id}/overview`,
      providesTags: (_r, _e, id) => [{ type: 'Project', id }],
    }),
    getProjectMembersDetail: builder.query<ProjectMemberUser[], Id>({
      query: (id) => `/projects/${id}/members`,
      providesTags: (_r, _e, id) => [{ type: 'ProjectMember', id }],
    }),
    addProjectMembers: builder.mutation<ProjectMemberUser[], { projectId: Id; user_ids: Array<number | string> }>({
      query: ({ projectId, user_ids }) => ({ url: `/projects/${projectId}/members`, method: 'POST', body: { user_ids } }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'ProjectMember', id: arg.projectId },
        { type: 'Project', id: arg.projectId },
        'Project',
      ],
    }),
    updateProjectMember: builder.mutation<ProjectMemberUser, { projectId: Id; userId: Id; hourly_rate?: number | string; is_admin?: boolean }>({
      query: ({ projectId, userId, ...body }) => ({ url: `/projects/${projectId}/members/${userId}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ProjectMember', id: arg.projectId }],
    }),
    deleteProjectMember: builder.mutation<{ message?: string }, { projectId: Id; userId: Id }>({
      query: ({ projectId, userId }) => ({ url: `/projects/${projectId}/members/${userId}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'ProjectMember', id: arg.projectId },
        { type: 'Project', id: arg.projectId },
        'Project',
      ],
    }),
    getProjectFiles: builder.query<ProjectFile[], Id>({
      query: (id) => `/projects/${id}/files`,
      providesTags: (_r, _e, id) => [{ type: 'ProjectFile', id }],
    }),
    createProjectFile: builder.mutation<ProjectFile, { projectId: Id; file_name: string; file_url: string; file_size?: number; mime_type?: string }>({
      query: ({ projectId, ...body }) => ({ url: `/projects/${projectId}/files`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ProjectFile', id: arg.projectId }],
    }),
    deleteProjectFile: builder.mutation<{ message?: string }, { projectId: Id; id: Id }>({
      query: ({ projectId, id }) => ({ url: `/projects/${projectId}/files/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ProjectFile', id: arg.projectId }],
    }),
    getProjectMilestones: builder.query<ProjectMilestone[], Id>({
      query: (id) => `/projects/${id}/milestones`,
      providesTags: (_r, _e, id) => [{ type: 'ProjectMilestone', id }],
    }),
    createProjectMilestone: builder.mutation<ProjectMilestone, { projectId: Id; title: string; due_date?: string; status?: string; cost?: number | string }>({
      query: ({ projectId, ...body }) => ({ url: `/projects/${projectId}/milestones`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ProjectMilestone', id: arg.projectId }],
    }),
    updateProjectMilestone: builder.mutation<ProjectMilestone, { projectId: Id; id: Id; title: string; due_date?: string; status?: string; cost?: number | string }>({
      query: ({ projectId, id, ...body }) => ({ url: `/projects/${projectId}/milestones/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ProjectMilestone', id: arg.projectId }],
    }),
    deleteProjectMilestone: builder.mutation<{ message?: string }, { projectId: Id; id: Id }>({
      query: ({ projectId, id }) => ({ url: `/projects/${projectId}/milestones/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ProjectMilestone', id: arg.projectId }, { type: 'ProjectTask', id: arg.projectId }],
    }),
    getProjectTaskStatuses: builder.query<ProjectTaskStatus[], Id>({
      query: (id) => `/projects/${id}/task-statuses`,
      providesTags: (_r, _e, id) => [{ type: 'ProjectTaskStatus', id }],
    }),
    createProjectTaskStatus: builder.mutation<ProjectTaskStatus, { projectId: Id; name: string; color?: string }>({
      query: ({ projectId, ...body }) => ({ url: `/projects/${projectId}/task-statuses`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ProjectTaskStatus', id: arg.projectId }],
    }),
    getProjectTasks: builder.query<ProjectTask[], {
      projectId: Id;
      search?: string;
      status?: string;
      assigned_to?: string | number;
      milestone_id?: string | number;
      hide_completed?: string;
    }>({
      query: ({ projectId, ...params }) => ({ url: `/projects/${projectId}/tasks`, params }),
      providesTags: (_r, _e, arg) => [{ type: 'ProjectTask', id: arg.projectId }],
    }),
    createProjectTask: builder.mutation<ProjectTask, { projectId: Id } & ProjectTaskInput>({
      query: ({ projectId, ...body }) => ({ url: `/projects/${projectId}/tasks`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'ProjectTask', id: arg.projectId },
        { type: 'Project', id: arg.projectId },
      ],
    }),
    updateProjectTask: builder.mutation<ProjectTask, { projectId: Id; id: Id } & ProjectTaskInput>({
      query: ({ projectId, id, ...body }) => ({ url: `/projects/${projectId}/tasks/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'ProjectTask', id: arg.projectId }],
    }),
    updateProjectTaskStatus: builder.mutation<ProjectTask, { projectId: Id; id: Id; status_id: number | string }>({
      query: ({ projectId, id, status_id }) => ({
        url: `/projects/${projectId}/tasks/${id}/status`,
        method: 'PATCH',
        body: { status_id },
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'ProjectTask', id: arg.projectId },
        { type: 'Project', id: arg.projectId },
      ],
    }),
    deleteProjectTask: builder.mutation<{ message?: string }, { projectId: Id; id: Id }>({
      query: ({ projectId, id }) => ({ url: `/projects/${projectId}/tasks/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'ProjectTask', id: arg.projectId },
        { type: 'Project', id: arg.projectId },
        'Task',
      ],
    }),

    getTasks: builder.query<ProjectTask[], {
      search?: string;
      status?: string;
      from?: string;
      to?: string;
      assigned_to?: string | number;
      project_id?: string | number;
      hide_completed?: string;
      my_tasks?: string;
      pinned?: string;
      date_field?: 'start' | 'due';
      recurring?: string;
      priority?: string;
    } | void>({
      query: (params) => ({ url: '/tasks', params: params || undefined }),
      providesTags: ['Task'],
    }),
    getTask: builder.query<ProjectTask, Id>({
      query: (id) => `/tasks/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Task', id }],
    }),
    createTask: builder.mutation<ProjectTask, ProjectTaskInput>({
      query: (body) => ({ url: '/tasks', method: 'POST', body }),
      invalidatesTags: ['Task', 'ProjectTask', 'Dashboard'],
    }),
    updateTask: builder.mutation<ProjectTask, WithId<ProjectTaskInput>>({
      query: ({ id, ...body }) => ({ url: `/tasks/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Task', id: arg.id }, 'Task', 'ProjectTask', 'Dashboard'],
    }),
    deleteTask: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/tasks/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Task', 'ProjectTask', 'Dashboard'],
    }),
    duplicateTask: builder.mutation<ProjectTask, Id>({
      query: (id) => ({ url: `/tasks/${id}/duplicate`, method: 'POST' }),
      invalidatesTags: ['Task', 'ProjectTask'],
    }),
    pinTask: builder.mutation<ProjectTask, Id>({
      query: (id) => ({ url: `/tasks/${id}/pin`, method: 'PATCH' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Task', id }, 'Task'],
    }),
    updateGlobalTaskStatus: builder.mutation<ProjectTask, { id: Id; status_id?: number | string; status_name?: string }>({
      query: ({ id, ...body }) => ({ url: `/tasks/${id}/status`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Task', id: arg.id }, 'Task', 'ProjectTask'],
    }),
    getTaskStatuses: builder.query<ProjectTaskStatus[], { project_id?: number | string } | void>({
      query: (params) => ({ url: '/tasks/statuses', params: params || undefined }),
      providesTags: ['TaskLookup'],
    }),
    getTaskCategories: builder.query<TaskCategory[], void>({
      query: () => '/tasks/categories',
      providesTags: ['TaskLookup'],
    }),
    createTaskCategory: builder.mutation<TaskCategory, { name: string }>({
      query: (body) => ({ url: '/tasks/categories', method: 'POST', body }),
      invalidatesTags: ['TaskLookup'],
    }),

    markTaskComplete: builder.mutation<ProjectTask, Id>({
      query: (id) => ({ url: `/tasks/${id}/complete`, method: 'PATCH' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Task', id }, 'Task', 'TaskHistory', 'TaskTimesheet'],
    }),
    markTaskIncomplete: builder.mutation<ProjectTask, Id>({
      query: (id) => ({ url: `/tasks/${id}/incomplete`, method: 'PATCH' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Task', id }, 'Task', 'TaskHistory'],
    }),
    getTaskFiles: builder.query<TaskFile[], Id>({
      query: (id) => `/tasks/${id}/files`,
      providesTags: (_r, _e, id) => [{ type: 'TaskFile', id }],
    }),
    createTaskFile: builder.mutation<TaskFile, { taskId: Id; file_name: string; file_url: string; file_size?: number; mime_type?: string }>({
      query: ({ taskId, ...body }) => ({ url: `/tasks/${taskId}/files`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskFile', id: arg.taskId }, { type: 'Task', id: arg.taskId }, 'TaskHistory'],
    }),
    deleteTaskFile: builder.mutation<{ message?: string }, { taskId: Id; id: Id }>({
      query: ({ taskId, id }) => ({ url: `/tasks/${taskId}/files/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskFile', id: arg.taskId }, { type: 'Task', id: arg.taskId }],
    }),
    getTaskSubTasks: builder.query<TaskSubTask[], Id>({
      query: (id) => `/tasks/${id}/subtasks`,
      providesTags: (_r, _e, id) => [{ type: 'TaskSubTask', id }],
    }),
    createTaskSubTask: builder.mutation<TaskSubTask, { taskId: Id; title: string; description?: string; start_date?: string; due_date?: string; assigned_to?: number | string | null }>({
      query: ({ taskId, ...body }) => ({ url: `/tasks/${taskId}/subtasks`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskSubTask', id: arg.taskId }, { type: 'Task', id: arg.taskId }, 'TaskHistory'],
    }),
    deleteTaskSubTask: builder.mutation<{ message?: string }, { taskId: Id; id: Id }>({
      query: ({ taskId, id }) => ({ url: `/tasks/${taskId}/subtasks/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskSubTask', id: arg.taskId }, { type: 'Task', id: arg.taskId }],
    }),
    getTaskComments: builder.query<TaskComment[], Id>({
      query: (id) => `/tasks/${id}/comments`,
      providesTags: (_r, _e, id) => [{ type: 'TaskComment', id }],
    }),
    createTaskComment: builder.mutation<TaskComment, { taskId: Id; message: string }>({
      query: ({ taskId, message }) => ({ url: `/tasks/${taskId}/comments`, method: 'POST', body: { message } }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskComment', id: arg.taskId }, { type: 'Task', id: arg.taskId }, 'TaskHistory'],
    }),
    deleteTaskComment: builder.mutation<{ message?: string }, { taskId: Id; id: Id }>({
      query: ({ taskId, id }) => ({ url: `/tasks/${taskId}/comments/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskComment', id: arg.taskId }, { type: 'Task', id: arg.taskId }],
    }),
    getTaskNotesList: builder.query<TaskNote[], Id>({
      query: (id) => `/tasks/${id}/notes`,
      providesTags: (_r, _e, id) => [{ type: 'TaskNote', id }],
    }),
    createTaskNoteItem: builder.mutation<TaskNote, { taskId: Id; note: string }>({
      query: ({ taskId, note }) => ({ url: `/tasks/${taskId}/notes`, method: 'POST', body: { note } }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskNote', id: arg.taskId }, { type: 'Task', id: arg.taskId }, 'TaskHistory'],
    }),
    deleteTaskNoteItem: builder.mutation<{ message?: string }, { taskId: Id; id: Id }>({
      query: ({ taskId, id }) => ({ url: `/tasks/${taskId}/notes/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskNote', id: arg.taskId }, { type: 'Task', id: arg.taskId }],
    }),
    getTaskTimesheets: builder.query<TaskTimesheet[], Id>({
      query: (id) => `/tasks/${id}/timesheets`,
      providesTags: (_r, _e, id) => [{ type: 'TaskTimesheet', id }],
    }),
    startTaskTimer: builder.mutation<TaskTimesheet, Id>({
      query: (id) => ({ url: `/tasks/${id}/timesheets/start`, method: 'POST' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'TaskTimesheet', id }, { type: 'Task', id }, 'TaskHistory'],
    }),
    stopTaskTimer: builder.mutation<TaskTimesheet, { id: Id; note?: string }>({
      query: ({ id, note }) => ({ url: `/tasks/${id}/timesheets/stop`, method: 'POST', body: { note } }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskTimesheet', id: arg.id }, { type: 'Task', id: arg.id }, 'Task', 'TaskHistory'],
    }),
    createTaskTimesheet: builder.mutation<TaskTimesheet, { taskId: Id; minutes: number | string; note?: string; started_at?: string; ended_at?: string }>({
      query: ({ taskId, ...body }) => ({ url: `/tasks/${taskId}/timesheets`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskTimesheet', id: arg.taskId }, { type: 'Task', id: arg.taskId }, 'TaskHistory'],
    }),
    deleteTaskTimesheet: builder.mutation<{ message?: string }, { taskId: Id; id: Id }>({
      query: ({ taskId, id }) => ({ url: `/tasks/${taskId}/timesheets/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'TaskTimesheet', id: arg.taskId }, { type: 'Task', id: arg.taskId }],
    }),
    getTaskHistory: builder.query<TaskHistoryItem[], Id>({
      query: (id) => `/tasks/${id}/history`,
      providesTags: (_r, _e, id) => [{ type: 'TaskHistory', id }],
    }),

    getProposals: builder.query<
      Proposal[],
      {
        search?: string;
        from?: string;
        to?: string;
        lead_id?: Id | 'all';
        status?: string;
      }
    >({
      query: (params = {}) => ({ url: '/proposals', params }),
      providesTags: ['Proposal'],
    }),
    getProposal: builder.query<Proposal, Id>({
      query: (id) => `/proposals/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Proposal', id }],
    }),
    getNextProposalNumber: builder.query<ProposalNumberPreview, void>({
      query: () => '/proposals/next-number',
    }),
    createProposal: builder.mutation<Proposal, ProposalInput>({
      query: (body) => ({ url: '/proposals', method: 'POST', body }),
      invalidatesTags: ['Proposal'],
    }),
    updateProposal: builder.mutation<Proposal, WithId<ProposalInput>>({
      query: ({ id, ...body }) => ({ url: `/proposals/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Proposal', id: arg.id }, 'Proposal'],
    }),
    deleteProposal: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/proposals/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Proposal'],
    }),
    sendProposal: builder.mutation<Proposal & { mailto?: string | null; message?: string }, Id>({
      query: (id) => ({ url: `/proposals/${id}/send`, method: 'POST' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Proposal', id }, 'Proposal'],
    }),
    markProposalSent: builder.mutation<Proposal, Id>({
      query: (id) => ({ url: `/proposals/${id}/mark-sent`, method: 'PATCH' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Proposal', id }, 'Proposal'],
    }),
    duplicateProposal: builder.mutation<Proposal, Id>({
      query: (id) => ({ url: `/proposals/${id}/duplicate`, method: 'POST' }),
      invalidatesTags: ['Proposal'],
    }),
    createInvoiceFromProposal: builder.mutation<{ invoice: Record<string, unknown>; proposal: Proposal; message?: string }, Id>({
      query: (id) => ({ url: `/proposals/${id}/create-invoice`, method: 'POST' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Proposal', id }, 'Proposal', 'Invoice'],
    }),

    getEstimates: builder.query<
      FinanceEstimate[],
      {
        search?: string;
        from?: string;
        to?: string;
        status?: string;
        client_id?: Id | 'all';
      }
    >({
      query: (params = {}) => ({ url: '/estimates', params }),
      providesTags: ['Estimate'],
    }),
    getEstimate: builder.query<FinanceEstimate, Id>({
      query: (id) => `/estimates/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Estimate', id }],
    }),
    getNextEstimateNumber: builder.query<EstimateNumberPreview, void>({
      query: () => '/estimates/next-number',
    }),
    createEstimate: builder.mutation<FinanceEstimate, FinanceEstimateInput>({
      query: (body) => ({ url: '/estimates', method: 'POST', body }),
      invalidatesTags: ['Estimate', 'ClientModule', 'Dashboard'],
    }),
    updateEstimate: builder.mutation<FinanceEstimate, WithId<FinanceEstimateInput>>({
      query: ({ id, ...body }) => ({ url: `/estimates/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Estimate', id: arg.id }, 'Estimate', 'ClientModule', 'Dashboard'],
    }),
    deleteEstimate: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/estimates/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Estimate', 'ClientModule', 'Dashboard'],
    }),
    sendEstimate: builder.mutation<FinanceEstimate & { mailto?: string | null; message?: string }, Id>({
      query: (id) => ({ url: `/estimates/${id}/send`, method: 'POST' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Estimate', id }, 'Estimate'],
    }),
    duplicateEstimate: builder.mutation<FinanceEstimate, Id>({
      query: (id) => ({ url: `/estimates/${id}/duplicate`, method: 'POST' }),
      invalidatesTags: ['Estimate'],
    }),
    createInvoiceFromEstimate: builder.mutation<{ invoice: Record<string, unknown>; estimate: FinanceEstimate }, Id>({
      query: (id) => ({ url: `/estimates/${id}/create-invoice`, method: 'POST' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Estimate', id }, 'Estimate', 'Invoice'],
    }),
    cancelEstimate: builder.mutation<FinanceEstimate, Id>({
      query: (id) => ({ url: `/estimates/${id}/cancel`, method: 'PATCH' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Estimate', id }, 'Estimate'],
    }),

    getInvoices: builder.query<
      FinanceInvoice[],
      {
        search?: string;
        from?: string;
        to?: string;
        status?: string;
        client_id?: Id | 'all';
      }
    >({
      query: (params = {}) => ({ url: '/invoices', params }),
      providesTags: ['Invoice'],
    }),
    getInvoice: builder.query<FinanceInvoice, Id>({
      query: (id) => `/invoices/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Invoice', id }],
    }),
    getNextInvoiceNumber: builder.query<InvoiceNumberPreview, void>({
      query: () => '/invoices/next-number',
    }),
    getTimelogInvoicePreview: builder.query<
      TimelogPreview,
      { project_id: Id; from: string; to: string }
    >({
      query: (params) => ({ url: '/invoices/timelog-preview', params }),
    }),
    createInvoice: builder.mutation<FinanceInvoice, FinanceInvoiceInput>({
      query: (body) => ({ url: '/invoices', method: 'POST', body }),
      invalidatesTags: ['Invoice', 'ClientModule', 'Dashboard'],
    }),
    updateInvoice: builder.mutation<FinanceInvoice, WithId<FinanceInvoiceInput>>({
      query: ({ id, ...body }) => ({ url: `/invoices/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Invoice', id: arg.id }, 'Invoice', 'ClientModule', 'Dashboard'],
    }),
    deleteInvoice: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/invoices/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Invoice', 'ClientModule', 'Dashboard'],
    }),
    sendInvoice: builder.mutation<FinanceInvoice & { mailto?: string | null; message?: string }, Id>({
      query: (id) => ({ url: `/invoices/${id}/send`, method: 'POST' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'Invoice', id }, 'Invoice'],
    }),
    duplicateInvoice: builder.mutation<FinanceInvoice, Id>({
      query: (id) => ({ url: `/invoices/${id}/duplicate`, method: 'POST' }),
      invalidatesTags: ['Invoice'],
    }),
    updateInvoiceShippingAddress: builder.mutation<FinanceInvoice, { id: Id; shipping_address: string }>({
      query: ({ id, shipping_address }) => ({
        url: `/invoices/${id}/shipping-address`,
        method: 'PATCH',
        body: { shipping_address },
      }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Invoice', id: arg.id }, 'Invoice'],
    }),
    uploadInvoiceFile: builder.mutation<FinanceInvoice, { id: Id; attachment_name?: string | null; attachment_url?: string | null }>({
      query: ({ id, ...body }) => ({ url: `/invoices/${id}/upload`, method: 'PATCH', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Invoice', id: arg.id }, 'Invoice'],
    }),

    getRecurringInvoices: builder.query<
      RecurringInvoice[],
      {
        search?: string;
        from?: string;
        to?: string;
        status?: string;
        client_id?: Id | 'all';
      }
    >({
      query: (params = {}) => ({ url: '/invoices/recurring', params }),
      providesTags: ['RecurringInvoice'],
    }),
    getRecurringInvoice: builder.query<RecurringInvoice, Id>({
      query: (id) => `/invoices/recurring/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'RecurringInvoice', id }],
    }),
    createRecurringInvoice: builder.mutation<RecurringInvoice, RecurringInvoiceInput>({
      query: (body) => ({ url: '/invoices/recurring', method: 'POST', body }),
      invalidatesTags: ['RecurringInvoice', 'Dashboard'],
    }),
    updateRecurringInvoice: builder.mutation<RecurringInvoice, WithId<RecurringInvoiceInput>>({
      query: ({ id, ...body }) => ({ url: `/invoices/recurring/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'RecurringInvoice', id: arg.id }, 'RecurringInvoice'],
    }),
    deleteRecurringInvoice: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/invoices/recurring/${id}`, method: 'DELETE' }),
      invalidatesTags: ['RecurringInvoice'],
    }),
    stopRecurringInvoice: builder.mutation<RecurringInvoice, Id>({
      query: (id) => ({ url: `/invoices/recurring/${id}/stop`, method: 'POST' }),
      invalidatesTags: (_r, _e, id) => [{ type: 'RecurringInvoice', id }, 'RecurringInvoice'],
    }),

    getPayments: builder.query<
      FinancePayment[],
      {
        search?: string;
        from?: string;
        to?: string;
        status?: string;
        client_id?: Id | 'all';
      }
    >({
      query: (params = {}) => ({ url: '/payments', params }),
      providesTags: ['Payment'],
    }),
    getPayment: builder.query<FinancePayment, Id>({
      query: (id) => `/payments/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Payment', id }],
    }),
    createPayment: builder.mutation<FinancePayment, FinancePaymentInput>({
      query: (body) => ({ url: '/payments', method: 'POST', body }),
      invalidatesTags: ['Payment', 'Invoice', 'Dashboard', 'ClientModule'],
    }),
    updatePayment: builder.mutation<FinancePayment, WithId<FinancePaymentInput>>({
      query: ({ id, ...body }) => ({ url: `/payments/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Payment', id: arg.id }, 'Payment', 'Invoice', 'Dashboard', 'ClientModule'],
    }),
    deletePayment: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/payments/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Payment', 'Invoice', 'Dashboard', 'ClientModule'],
    }),
    createBulkPayments: builder.mutation<FinancePayment[], { payments: FinancePaymentInput[] }>({
      query: (body) => ({ url: '/payments/bulk', method: 'POST', body }),
      invalidatesTags: ['Payment', 'Invoice', 'Dashboard'],
    }),

    getExpenses: builder.query<
      FinanceExpense[],
      {
        search?: string;
        from?: string;
        to?: string;
        status?: string;
      }
    >({
      query: (params = {}) => ({ url: '/expenses', params }),
      providesTags: ['Expense'],
    }),
    getExpense: builder.query<FinanceExpense, Id>({
      query: (id) => `/expenses/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Expense', id }],
    }),
    createExpense: builder.mutation<FinanceExpense, FinanceExpenseInput>({
      query: (body) => ({ url: '/expenses', method: 'POST', body }),
      invalidatesTags: ['Expense', 'Project'],
    }),
    updateExpense: builder.mutation<FinanceExpense, WithId<FinanceExpenseInput>>({
      query: ({ id, ...body }) => ({ url: `/expenses/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Expense', id: arg.id }, 'Expense', 'Project'],
    }),
    updateExpenseStatus: builder.mutation<FinanceExpense, { id: Id; status: string }>({
      query: ({ id, status }) => ({ url: `/expenses/${id}/status`, method: 'PATCH', body: { status } }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Expense', id: arg.id }, 'Expense', 'Project'],
    }),
    deleteExpense: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/expenses/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Expense', 'Project'],
    }),
    getExpenseCategories: builder.query<ExpenseCategory[], void>({
      query: () => '/expenses/categories',
      providesTags: ['ExpenseCategory'],
    }),
    createExpenseCategory: builder.mutation<ExpenseCategory, { name: string }>({
      query: (body) => ({ url: '/expenses/categories', method: 'POST', body }),
      invalidatesTags: ['ExpenseCategory'],
    }),

    getBankAccounts: builder.query<
      BankAccount[],
      { search?: string; type?: string; status?: string } | void
    >({
      query: (params) => ({ url: '/bank-accounts', params: params || undefined }),
      providesTags: ['BankAccount'],
    }),
    getBankAccount: builder.query<BankAccount, Id>({
      query: (id) => `/bank-accounts/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'BankAccount', id }],
    }),
    createBankAccount: builder.mutation<BankAccount, BankAccountInput>({
      query: (body) => ({ url: '/bank-accounts', method: 'POST', body }),
      invalidatesTags: ['BankAccount'],
    }),
    updateBankAccount: builder.mutation<BankAccount, WithId<BankAccountInput>>({
      query: ({ id, ...body }) => ({ url: `/bank-accounts/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'BankAccount', id: arg.id }, 'BankAccount'],
    }),
    updateBankAccountStatus: builder.mutation<BankAccount, { id: Id; status: string }>({
      query: ({ id, status }) => ({ url: `/bank-accounts/${id}/status`, method: 'PATCH', body: { status } }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'BankAccount', id: arg.id }, 'BankAccount'],
    }),
    deleteBankAccount: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/bank-accounts/${id}`, method: 'DELETE' }),
      invalidatesTags: ['BankAccount'],
    }),
    depositBankAccount: builder.mutation<BankAccount, { id: Id; amount: number | string; memo?: string; transaction_date?: string }>({
      query: ({ id, ...body }) => ({ url: `/bank-accounts/${id}/deposit`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'BankAccount', id: arg.id }, 'BankAccount'],
    }),
    withdrawBankAccount: builder.mutation<BankAccount, { id: Id; amount: number | string; memo?: string; transaction_date?: string }>({
      query: ({ id, ...body }) => ({ url: `/bank-accounts/${id}/withdraw`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'BankAccount', id: arg.id }, 'BankAccount'],
    }),
    transferBankAccount: builder.mutation<
      BankAccount,
      { id: Id; to_account_id: number | string; amount: number | string; exchange_rate?: number | string; memo?: string; transaction_date?: string }
    >({
      query: ({ id, ...body }) => ({ url: `/bank-accounts/${id}/transfer`, method: 'POST', body }),
      invalidatesTags: ['BankAccount'],
    }),
    deleteBankTransaction: builder.mutation<{ message?: string }, { id: Id; txnId: Id }>({
      query: ({ id, txnId }) => ({ url: `/bank-accounts/${id}/transactions/${txnId}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'BankAccount', id: arg.id }, 'BankAccount'],
    }),

    getCreditNotes: builder.query<
      FinanceCreditNote[],
      {
        search?: string;
        from?: string;
        to?: string;
        status?: string;
        client_id?: Id | 'all';
      }
    >({
      query: (params = {}) => ({ url: '/credit-notes', params }),
      providesTags: ['CreditNote'],
    }),
    getCreditNote: builder.query<FinanceCreditNote, Id>({
      query: (id) => `/credit-notes/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'CreditNote', id }],
    }),
    getNextCreditNoteNumber: builder.query<CreditNoteNumberPreview, void>({
      query: () => '/credit-notes/next-number',
    }),
    createCreditNote: builder.mutation<FinanceCreditNote, FinanceCreditNoteInput>({
      query: (body) => ({ url: '/credit-notes', method: 'POST', body }),
      invalidatesTags: ['CreditNote', 'Invoice', 'ClientModule'],
    }),
    updateCreditNote: builder.mutation<FinanceCreditNote, WithId<FinanceCreditNoteInput>>({
      query: ({ id, ...body }) => ({ url: `/credit-notes/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'CreditNote', id: arg.id }, 'CreditNote', 'Invoice', 'ClientModule'],
    }),
    deleteCreditNote: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/credit-notes/${id}`, method: 'DELETE' }),
      invalidatesTags: ['CreditNote', 'Invoice', 'ClientModule'],
    }),

    getEvents: builder.query<
      CrmEvent[],
      {
        search?: string;
        from?: string;
        to?: string;
        employee_id?: Id | 'all';
        client_id?: Id | 'all';
        status?: string;
        mine?: boolean | '1' | 'true';
      }
    >({
      query: (params = {}) => ({
        url: '/events',
        params: {
          ...params,
          mine: params.mine === true || params.mine === '1' || params.mine === 'true' ? '1' : undefined,
        },
      }),
      providesTags: ['Event'],
    }),
    getEvent: builder.query<CrmEvent, Id>({
      query: (id) => `/events/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Event', id }],
    }),
    createEvent: builder.mutation<CrmEvent, CrmEventInput>({
      query: (body) => ({ url: '/events', method: 'POST', body }),
      invalidatesTags: ['Event', 'Dashboard'],
    }),
    updateEvent: builder.mutation<CrmEvent, WithId<CrmEventInput>>({
      query: ({ id, ...body }) => ({ url: `/events/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Event', id: arg.id }, 'Event', 'Dashboard'],
    }),
    deleteEvent: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/events/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Event', 'Dashboard'],
    }),

    getFinanceReport: builder.query<
      FinanceReport,
      {
        from?: string;
        to?: string;
        view?: string;
        client_id?: Id | 'all';
        project_id?: Id | 'all';
        status?: string;
        search?: string;
      }
    >({
      query: (params = {}) => ({ url: '/reports/finance', params }),
      providesTags: ['FinanceReport'],
    }),
    getExpenseReport: builder.query<
      ExpenseReport,
      {
        from?: string;
        to?: string;
        category_id?: Id | 'all';
        employee_id?: Id | 'all';
        project_id?: Id | 'all';
      }
    >({
      query: (params = {}) => ({ url: '/reports/expenses', params }),
      providesTags: ['ExpenseReport'],
    }),
    getDealReport: builder.query<
      DealReport,
      {
        tab?: string;
        from?: string;
        to?: string;
        agent_id?: Id | 'all';
        pipeline_id?: Id | 'all';
        category?: string;
        year?: number | string;
      }
    >({
      query: (params = {}) => ({ url: '/reports/deals', params }),
      providesTags: ['DealReport'],
    }),

    getCompanySettings: builder.query<CompanySettings, void>({
      query: () => '/settings/company',
      providesTags: ['CompanySettings'],
    }),
    updateCompanySettings: builder.mutation<CompanySettings, CompanySettingsInput>({
      query: (body) => ({ url: '/settings/company', method: 'PUT', body }),
      invalidatesTags: ['CompanySettings'],
    }),
    getBusinessAddresses: builder.query<BusinessAddress[], void>({
      query: () => '/settings/addresses',
      providesTags: ['BusinessAddress'],
    }),
    getBusinessAddress: builder.query<BusinessAddress, Id>({
      query: (id) => `/settings/addresses/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'BusinessAddress', id }],
    }),
    createBusinessAddress: builder.mutation<BusinessAddress, BusinessAddressInput>({
      query: (body) => ({ url: '/settings/addresses', method: 'POST', body }),
      invalidatesTags: ['BusinessAddress'],
    }),
    updateBusinessAddress: builder.mutation<BusinessAddress, WithId<BusinessAddressInput>>({
      query: ({ id, ...body }) => ({ url: `/settings/addresses/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'BusinessAddress', id: arg.id }, 'BusinessAddress'],
    }),
    setDefaultBusinessAddress: builder.mutation<BusinessAddress, Id>({
      query: (id) => ({ url: `/settings/addresses/${id}/default`, method: 'PATCH' }),
      invalidatesTags: ['BusinessAddress'],
    }),
    deleteBusinessAddress: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/settings/addresses/${id}`, method: 'DELETE' }),
      invalidatesTags: ['BusinessAddress'],
    }),

    getProfile: builder.query<UserProfile, void>({
      query: () => '/settings/profile',
      providesTags: ['UserProfile'],
    }),
    getManagedUsers: builder.query<ManagedUser[], void>({
      query: () => '/settings/users',
      providesTags: ['ManagedUser'],
    }),
    createManagedUser: builder.mutation<ManagedUser, ManagedUserInput>({
      query: (body) => ({ url: '/settings/users', method: 'POST', body }),
      invalidatesTags: ['ManagedUser', 'Lookup'],
    }),
    updateManagedUser: builder.mutation<ManagedUser, WithId<ManagedUserInput>>({
      query: ({ id, ...body }) => ({ url: `/settings/users/${id}`, method: 'PUT', body }),
      invalidatesTags: ['ManagedUser', 'Lookup'],
    }),
    updateProfile: builder.mutation<UserProfile, UserProfileInput>({
      query: (body) => ({ url: '/settings/profile', method: 'PUT', body }),
      invalidatesTags: ['UserProfile'],
    }),
    getEmergencyContacts: builder.query<EmergencyContact[], void>({
      query: () => '/settings/profile/emergency-contacts',
      providesTags: ['EmergencyContact'],
    }),
    createEmergencyContact: builder.mutation<EmergencyContact, EmergencyContactInput>({
      query: (body) => ({ url: '/settings/profile/emergency-contacts', method: 'POST', body }),
      invalidatesTags: ['EmergencyContact'],
    }),
    updateEmergencyContact: builder.mutation<EmergencyContact, WithId<EmergencyContactInput>>({
      query: ({ id, ...body }) => ({
        url: `/settings/profile/emergency-contacts/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: ['EmergencyContact'],
    }),
    deleteEmergencyContact: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/settings/profile/emergency-contacts/${id}`, method: 'DELETE' }),
      invalidatesTags: ['EmergencyContact'],
    }),
    getProfileDocuments: builder.query<ProfileDocument[], void>({
      query: () => '/settings/profile/documents',
      providesTags: ['ProfileDocument'],
    }),
    createProfileDocument: builder.mutation<ProfileDocument, ProfileDocumentInput>({
      query: (body) => ({ url: '/settings/profile/documents', method: 'POST', body }),
      invalidatesTags: ['ProfileDocument'],
    }),
    deleteProfileDocument: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/settings/profile/documents/${id}`, method: 'DELETE' }),
      invalidatesTags: ['ProfileDocument'],
    }),

    getProducts: builder.query<Product[], { search?: string } | void>({
      query: (params) => ({ url: '/products', params: params || undefined }),
      providesTags: ['Product'],
    }),
    getProduct: builder.query<Product, Id>({
      query: (id) => `/products/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Product', id }],
    }),
    createProduct: builder.mutation<Product, ProductInput>({
      query: (body) => ({ url: '/products', method: 'POST', body }),
      invalidatesTags: ['Product'],
    }),
    updateProduct: builder.mutation<Product, WithId<ProductInput>>({
      query: ({ id, ...body }) => ({ url: `/products/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'Product', id: arg.id }, 'Product'],
    }),
    deleteProduct: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/products/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Product'],
    }),
    getProductCategories: builder.query<ProductCategory[], void>({
      query: () => '/products/categories',
      providesTags: ['ProductLookup'],
    }),
    createProductCategory: builder.mutation<ProductCategory, { name: string }>({
      query: (body) => ({ url: '/products/categories', method: 'POST', body }),
      invalidatesTags: ['ProductLookup'],
    }),
    getProductSubCategories: builder.query<ProductSubCategory[], { category_id?: Id } | void>({
      query: (params) => ({ url: '/products/sub-categories', params: params || undefined }),
      providesTags: ['ProductLookup'],
    }),
    createProductSubCategory: builder.mutation<ProductSubCategory, { name: string; category_id?: Id | null }>({
      query: (body) => ({ url: '/products/sub-categories', method: 'POST', body }),
      invalidatesTags: ['ProductLookup'],
    }),
    getTaxes: builder.query<Tax[], void>({
      query: () => '/products/taxes',
      providesTags: ['ProductLookup'],
    }),
    createTax: builder.mutation<Tax, { name: string; rate_percent: number | string }>({
      query: (body) => ({ url: '/products/taxes', method: 'POST', body }),
      invalidatesTags: ['ProductLookup'],
    }),

    getDealFiles: builder.query<DealFile[], Id>({
      query: (dealId) => `/deals/${dealId}/files`,
      providesTags: (_r, _e, dealId) => [{ type: 'DealFile', id: dealId }],
    }),
    createDealFile: builder.mutation<DealFile, { dealId: Id } & DealFileInput>({
      query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/files`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'DealFile', id: arg.dealId }, { type: 'DealHistory', id: arg.dealId }],
    }),
    deleteDealFile: builder.mutation<{ message?: string }, { dealId: Id; id: Id }>({
      query: ({ dealId, id }) => ({ url: `/deals/${dealId}/files/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'DealFile', id: arg.dealId }, { type: 'DealHistory', id: arg.dealId }],
    }),

    getDealFollowUps: builder.query<DealFollowUp[], Id>({
      query: (dealId) => `/deals/${dealId}/follow-ups`,
      providesTags: (_r, _e, dealId) => [{ type: 'DealFollowUp', id: dealId }],
    }),
    getDealFollowUp: builder.query<DealFollowUp, { dealId: Id; id: Id }>({
      query: ({ dealId, id }) => `/deals/${dealId}/follow-ups/${id}`,
      providesTags: (_r, _e, arg) => [{ type: 'DealFollowUp', id: arg.dealId }],
    }),
    createDealFollowUp: builder.mutation<DealFollowUp, { dealId: Id } & DealFollowUpInput>({
      query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/follow-ups`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'DealFollowUp', id: arg.dealId },
        { type: 'Deal', id: arg.dealId },
        { type: 'DealHistory', id: arg.dealId },
        'Deal',
        'Dashboard',
      ],
    }),
    updateDealFollowUp: builder.mutation<DealFollowUp, { dealId: Id; id: Id } & DealFollowUpInput>({
      query: ({ dealId, id, ...body }) => ({ url: `/deals/${dealId}/follow-ups/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'DealFollowUp', id: arg.dealId },
        { type: 'Deal', id: arg.dealId },
        { type: 'DealHistory', id: arg.dealId },
        'Deal',
        'Dashboard',
      ],
    }),
    deleteDealFollowUp: builder.mutation<{ message?: string }, { dealId: Id; id: Id }>({
      query: ({ dealId, id }) => ({ url: `/deals/${dealId}/follow-ups/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [
        { type: 'DealFollowUp', id: arg.dealId },
        { type: 'DealHistory', id: arg.dealId },
        'Dashboard',
      ],
    }),

    getDealProposals: builder.query<DealProposal[], Id>({
      query: (dealId) => `/deals/${dealId}/proposals`,
      providesTags: (_r, _e, dealId) => [{ type: 'DealProposal', id: dealId }],
    }),
    getDealProposal: builder.query<DealProposal, { dealId: Id; id: Id }>({
      query: ({ dealId, id }) => `/deals/${dealId}/proposals/${id}`,
      providesTags: (_r, _e, arg) => [{ type: 'DealProposal', id: arg.dealId }],
    }),
    createDealProposal: builder.mutation<DealProposal, { dealId: Id } & DealProposalInput>({
      query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/proposals`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'DealProposal', id: arg.dealId }, { type: 'DealHistory', id: arg.dealId }],
    }),
    updateDealProposal: builder.mutation<DealProposal, { dealId: Id; id: Id } & DealProposalInput>({
      query: ({ dealId, id, ...body }) => ({ url: `/deals/${dealId}/proposals/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'DealProposal', id: arg.dealId }, { type: 'DealHistory', id: arg.dealId }],
    }),
    deleteDealProposal: builder.mutation<{ message?: string }, { dealId: Id; id: Id }>({
      query: ({ dealId, id }) => ({ url: `/deals/${dealId}/proposals/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'DealProposal', id: arg.dealId }, { type: 'DealHistory', id: arg.dealId }],
    }),

    getDealNotes: builder.query<DealNote[], Id>({
      query: (dealId) => `/deals/${dealId}/notes`,
      providesTags: (_r, _e, dealId) => [{ type: 'DealNote', id: dealId }],
    }),
    getDealNote: builder.query<DealNote, { dealId: Id; id: Id }>({
      query: ({ dealId, id }) => `/deals/${dealId}/notes/${id}`,
      providesTags: (_r, _e, arg) => [{ type: 'DealNote', id: arg.dealId }],
    }),
    createDealNote: builder.mutation<DealNote, { dealId: Id } & DealNoteInput>({
      query: ({ dealId, ...body }) => ({ url: `/deals/${dealId}/notes`, method: 'POST', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'DealNote', id: arg.dealId }, { type: 'DealHistory', id: arg.dealId }],
    }),
    updateDealNote: builder.mutation<DealNote, { dealId: Id; id: Id } & DealNoteInput>({
      query: ({ dealId, id, ...body }) => ({ url: `/deals/${dealId}/notes/${id}`, method: 'PUT', body }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'DealNote', id: arg.dealId }, { type: 'DealHistory', id: arg.dealId }],
    }),
    deleteDealNote: builder.mutation<{ message?: string }, { dealId: Id; id: Id }>({
      query: ({ dealId, id }) => ({ url: `/deals/${dealId}/notes/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, arg) => [{ type: 'DealNote', id: arg.dealId }, { type: 'DealHistory', id: arg.dealId }],
    }),

    getDealHistory: builder.query<DealHistoryItem[], Id>({
      query: (dealId) => `/deals/${dealId}/history`,
      providesTags: (_r, _e, dealId) => [{ type: 'DealHistory', id: dealId }],
    }),

    // ---- Sticky notes ----
    getStickyNotes: builder.query<StickyNote[], void>({
      query: () => '/sticky-notes',
      providesTags: ['StickyNote'],
    }),
    createStickyNote: builder.mutation<StickyNote, StickyNoteInput>({
      query: (body) => ({ url: '/sticky-notes', method: 'POST', body }),
      invalidatesTags: ['StickyNote'],
    }),
    updateStickyNote: builder.mutation<StickyNote, WithId<StickyNoteInput>>({
      query: ({ id, ...body }) => ({ url: `/sticky-notes/${id}`, method: 'PUT', body }),
      invalidatesTags: ['StickyNote'],
    }),
    deleteStickyNote: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/sticky-notes/${id}`, method: 'DELETE' }),
      invalidatesTags: ['StickyNote'],
    }),

    // ---- Notifications ----
    getNotifications: builder.query<AppNotification[], { unread?: boolean; limit?: number } | void>({
      query: (args) => {
        const params = new URLSearchParams();
        if (args?.unread) params.set('unread', '1');
        if (args?.limit) params.set('limit', String(args.limit));
        const qs = params.toString();
        return `/notifications${qs ? `?${qs}` : ''}`;
      },
      providesTags: ['Notification'],
    }),
    getNotificationUnreadCount: builder.query<{ count: number }, void>({
      query: () => '/notifications/unread-count',
      providesTags: ['Notification'],
    }),
    markNotificationRead: builder.mutation<AppNotification, Id>({
      query: (id) => ({ url: `/notifications/${id}/read`, method: 'PATCH' }),
      invalidatesTags: ['Notification'],
    }),
    markAllNotificationsRead: builder.mutation<{ updated: number }, void>({
      query: () => ({ url: '/notifications/read-all', method: 'PATCH' }),
      invalidatesTags: ['Notification'],
    }),
    deleteNotification: builder.mutation<{ message?: string }, Id>({
      query: (id) => ({ url: `/notifications/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Notification'],
    }),

    // ---- Lookups ----
    getUsers: builder.query<User[], void>({ query: () => '/users', providesTags: ['Lookup'] }),
    getLeadSources: builder.query<LeadSource[], void>({ query: () => '/lead-sources', providesTags: ['Lookup'] }),
    createLeadSource: builder.mutation<LeadSource, { name: string }>({
      query: (body) => ({ url: '/lead-sources', method: 'POST', body }),
      invalidatesTags: ['Lookup'],
    }),
    getDealCategories: builder.query<DealCategory[], void>({
      query: () => '/deal-categories',
      providesTags: ['Lookup'],
    }),
    createDealCategory: builder.mutation<DealCategory, { name: string }>({
      query: (body) => ({ url: '/deal-categories', method: 'POST', body }),
      invalidatesTags: ['Lookup'],
    }),
    getClientCategories: builder.query<ClientCategory[], void>({
      query: () => '/client-categories',
      providesTags: ['Lookup'],
    }),
    createClientCategory: builder.mutation<ClientCategory, { name: string }>({
      query: (body) => ({ url: '/client-categories', method: 'POST', body }),
      invalidatesTags: ['Lookup'],
    }),
    getClientSubCategories: builder.query<ClientSubCategory[], { category?: string; category_id?: Id }>({
      query: (params = {}) => ({ url: '/client-sub-categories', params }),
      providesTags: ['Lookup'],
    }),
    createClientSubCategory: builder.mutation<ClientSubCategory, { name: string; category?: string; category_id?: Id }>({
      query: (body) => ({ url: '/client-sub-categories', method: 'POST', body }),
      invalidatesTags: ['Lookup'],
    }),
    getPipelines: builder.query<Pipeline[], void>({ query: () => '/pipelines', providesTags: ['Lookup'] }),
    getStages: builder.query<Stage[], { pipeline_id?: Id }>({
      query: (params = {}) => ({ url: '/stages', params }),
      providesTags: ['Lookup'],
    }),
    getSalutations: builder.query<NamedLookup[], void>({
      query: () => '/salutations',
      providesTags: ['Lookup'],
    }),
    getGenders: builder.query<NamedLookup[], void>({
      query: () => '/genders',
      providesTags: ['Lookup'],
    }),
    getLanguages: builder.query<NamedLookup[], void>({
      query: () => '/languages',
      providesTags: ['Lookup'],
    }),
    getCountries: builder.query<CountryLookup[], void>({
      query: () => '/countries',
      providesTags: ['Lookup'],
    }),
    getCurrencies: builder.query<CurrencyLookup[], void>({
      query: () => '/currencies',
      providesTags: ['Lookup'],
    }),
    getUnitTypes: builder.query<NamedLookup[], void>({
      query: () => '/unit_types',
      providesTags: ['Lookup'],
    }),
    getPaymentGateways: builder.query<NamedLookup[], void>({
      query: () => '/payment_gateways',
      providesTags: ['Lookup'],
    }),
    getCreditNoteReasons: builder.query<NamedLookup[], void>({
      query: () => '/credit_note_reasons',
      providesTags: ['Lookup'],
    }),
    getTaskPriorities: builder.query<NamedLookup[], void>({
      query: () => '/task_priorities',
      providesTags: ['Lookup'],
    }),
    getProjectStatuses: builder.query<NamedLookup[], void>({
      query: () => '/project_statuses',
      providesTags: ['Lookup'],
    }),
  }),
});

export const {
  useLoginMutation,
  useLogoutMutation,
  useGetMeQuery,
  useGetDashboardStatsQuery,
  useGetClientsQuery,
  useGetClientQuery,
  useCreateClientMutation,
  useUpdateClientMutation,
  useDeleteClientMutation,
  useGetClientStatsQuery,
  useGetClientChartSummaryQuery,
  useGetClientProjectsQuery,
  useCreateClientProjectMutation,
  useUpdateClientProjectMutation,
  useDeleteClientProjectMutation,
  useGetClientInvoicesQuery,
  useCreateClientInvoiceMutation,
  useDeleteClientInvoiceMutation,
  useGetClientEstimatesQuery,
  useCreateClientEstimateMutation,
  useDeleteClientEstimateMutation,
  useGetClientCreditNotesQuery,
  useCreateClientCreditNoteMutation,
  useDeleteClientCreditNoteMutation,
  useGetClientPaymentsQuery,
  useCreateClientPaymentMutation,
  useDeleteClientPaymentMutation,
  useGetClientContactsQuery,
  useCreateClientContactMutation,
  useUpdateClientContactMutation,
  useDeleteClientContactMutation,
  useGetClientDocumentsQuery,
  useCreateClientDocumentMutation,
  useDeleteClientDocumentMutation,
  useGetClientNotesQuery,
  useCreateClientNoteMutation,
  useUpdateClientNoteMutation,
  useDeleteClientNoteMutation,
  useGetClientTicketsQuery,
  useCreateClientTicketMutation,
  useDeleteClientTicketMutation,
  useGetClientOrdersQuery,
  useCreateClientOrderMutation,
  useDeleteClientOrderMutation,
  useGetLeadsQuery,
  useGetLeadQuery,
  useCreateLeadMutation,
  useUpdateLeadMutation,
  useDeleteLeadMutation,
  useConvertLeadToClientMutation,
  useGetLeadNotesQuery,
  useGetLeadNoteQuery,
  useCreateLeadNoteMutation,
  useUpdateLeadNoteMutation,
  useDeleteLeadNoteMutation,
  useGetDealsQuery,
  useGetDealQuery,
  useCreateDealMutation,
  useUpdateDealMutation,
  useUpdateDealStageMutation,
  useDeleteDealMutation,
  useGetContractsQuery,
  useGetContractQuery,
  useCreateContractMutation,
  useUpdateContractMutation,
  useDeleteContractMutation,
  useCopyContractMutation,
  useSignContractMutation,
  useGetContractTypesQuery,
  useGetNextContractNumberQuery,
  useCreateContractTypeMutation,
  useGetContractDiscussionsQuery,
  useCreateContractDiscussionMutation,
  useUpdateContractDiscussionMutation,
  useDeleteContractDiscussionMutation,
  useGetContractFilesQuery,
  useCreateContractFileMutation,
  useDeleteContractFileMutation,
  useGetContractRenewalsQuery,
  useCreateContractRenewalMutation,
  useDeleteContractRenewalMutation,
  useGetProjectsQuery,
  useGetProjectQuery,
  useCreateProjectMutation,
  useUpdateProjectMutation,
  useDeleteProjectMutation,
  useDuplicateProjectMutation,
  usePinProjectMutation,
  useArchiveProjectMutation,
  useGetProjectCategoriesQuery,
  useCreateProjectCategoryMutation,
  useGetProjectLabelsQuery,
  useCreateProjectLabelMutation,
  useGetProjectDepartmentsQuery,
  useGetProjectOverviewQuery,
  useGetProjectMembersDetailQuery,
  useAddProjectMembersMutation,
  useUpdateProjectMemberMutation,
  useDeleteProjectMemberMutation,
  useGetProjectFilesQuery,
  useCreateProjectFileMutation,
  useDeleteProjectFileMutation,
  useGetProjectMilestonesQuery,
  useCreateProjectMilestoneMutation,
  useUpdateProjectMilestoneMutation,
  useDeleteProjectMilestoneMutation,
  useGetProjectTaskStatusesQuery,
  useCreateProjectTaskStatusMutation,
  useGetProjectTasksQuery,
  useCreateProjectTaskMutation,
  useUpdateProjectTaskMutation,
  useUpdateProjectTaskStatusMutation,
  useDeleteProjectTaskMutation,
  useGetTasksQuery,
  useGetTaskQuery,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useDeleteTaskMutation,
  useDuplicateTaskMutation,
  usePinTaskMutation,
  useUpdateGlobalTaskStatusMutation,
  useGetTaskStatusesQuery,
  useGetTaskCategoriesQuery,
  useCreateTaskCategoryMutation,
  useMarkTaskCompleteMutation,
  useMarkTaskIncompleteMutation,
  useGetTaskFilesQuery,
  useCreateTaskFileMutation,
  useDeleteTaskFileMutation,
  useGetTaskSubTasksQuery,
  useCreateTaskSubTaskMutation,
  useDeleteTaskSubTaskMutation,
  useGetTaskCommentsQuery,
  useCreateTaskCommentMutation,
  useDeleteTaskCommentMutation,
  useGetTaskNotesListQuery,
  useCreateTaskNoteItemMutation,
  useDeleteTaskNoteItemMutation,
  useGetTaskTimesheetsQuery,
  useStartTaskTimerMutation,
  useStopTaskTimerMutation,
  useCreateTaskTimesheetMutation,
  useDeleteTaskTimesheetMutation,
  useGetTaskHistoryQuery,
  useGetProposalsQuery,
  useGetProposalQuery,
  useGetNextProposalNumberQuery,
  useCreateProposalMutation,
  useUpdateProposalMutation,
  useDeleteProposalMutation,
  useSendProposalMutation,
  useMarkProposalSentMutation,
  useDuplicateProposalMutation,
  useCreateInvoiceFromProposalMutation,
  useGetEstimatesQuery,
  useGetEstimateQuery,
  useGetNextEstimateNumberQuery,
  useCreateEstimateMutation,
  useUpdateEstimateMutation,
  useDeleteEstimateMutation,
  useSendEstimateMutation,
  useDuplicateEstimateMutation,
  useCreateInvoiceFromEstimateMutation,
  useCancelEstimateMutation,
  useGetInvoicesQuery,
  useGetInvoiceQuery,
  useGetNextInvoiceNumberQuery,
  useLazyGetTimelogInvoicePreviewQuery,
  useCreateInvoiceMutation,
  useUpdateInvoiceMutation,
  useDeleteInvoiceMutation,
  useSendInvoiceMutation,
  useDuplicateInvoiceMutation,
  useUpdateInvoiceShippingAddressMutation,
  useUploadInvoiceFileMutation,
  useGetRecurringInvoicesQuery,
  useGetRecurringInvoiceQuery,
  useCreateRecurringInvoiceMutation,
  useUpdateRecurringInvoiceMutation,
  useDeleteRecurringInvoiceMutation,
  useStopRecurringInvoiceMutation,
  useGetPaymentsQuery,
  useGetPaymentQuery,
  useCreatePaymentMutation,
  useUpdatePaymentMutation,
  useDeletePaymentMutation,
  useCreateBulkPaymentsMutation,
  useGetExpensesQuery,
  useGetExpenseQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useUpdateExpenseStatusMutation,
  useDeleteExpenseMutation,
  useGetExpenseCategoriesQuery,
  useCreateExpenseCategoryMutation,
  useGetBankAccountsQuery,
  useGetBankAccountQuery,
  useCreateBankAccountMutation,
  useUpdateBankAccountMutation,
  useUpdateBankAccountStatusMutation,
  useDeleteBankAccountMutation,
  useDepositBankAccountMutation,
  useWithdrawBankAccountMutation,
  useTransferBankAccountMutation,
  useDeleteBankTransactionMutation,
  useGetCreditNotesQuery,
  useGetCreditNoteQuery,
  useGetNextCreditNoteNumberQuery,
  useCreateCreditNoteMutation,
  useUpdateCreditNoteMutation,
  useDeleteCreditNoteMutation,
  useGetEventsQuery,
  useGetEventQuery,
  useCreateEventMutation,
  useUpdateEventMutation,
  useDeleteEventMutation,
  useGetFinanceReportQuery,
  useGetExpenseReportQuery,
  useGetDealReportQuery,
  useGetCompanySettingsQuery,
  useUpdateCompanySettingsMutation,
  useGetBusinessAddressesQuery,
  useGetBusinessAddressQuery,
  useCreateBusinessAddressMutation,
  useUpdateBusinessAddressMutation,
  useSetDefaultBusinessAddressMutation,
  useDeleteBusinessAddressMutation,
  useGetProfileQuery,
  useGetManagedUsersQuery,
  useCreateManagedUserMutation,
  useUpdateManagedUserMutation,
  useUpdateProfileMutation,
  useGetEmergencyContactsQuery,
  useCreateEmergencyContactMutation,
  useUpdateEmergencyContactMutation,
  useDeleteEmergencyContactMutation,
  useGetProfileDocumentsQuery,
  useCreateProfileDocumentMutation,
  useDeleteProfileDocumentMutation,
  useGetProductsQuery,
  useGetProductQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
  useGetProductCategoriesQuery,
  useCreateProductCategoryMutation,
  useGetProductSubCategoriesQuery,
  useCreateProductSubCategoryMutation,
  useGetTaxesQuery,
  useCreateTaxMutation,
  useGetDealFilesQuery,
  useCreateDealFileMutation,
  useDeleteDealFileMutation,
  useGetDealFollowUpsQuery,
  useGetDealFollowUpQuery,
  useCreateDealFollowUpMutation,
  useUpdateDealFollowUpMutation,
  useDeleteDealFollowUpMutation,
  useGetDealProposalsQuery,
  useGetDealProposalQuery,
  useCreateDealProposalMutation,
  useUpdateDealProposalMutation,
  useDeleteDealProposalMutation,
  useGetDealNotesQuery,
  useGetDealNoteQuery,
  useCreateDealNoteMutation,
  useUpdateDealNoteMutation,
  useDeleteDealNoteMutation,
  useGetDealHistoryQuery,
  useGetStickyNotesQuery,
  useCreateStickyNoteMutation,
  useUpdateStickyNoteMutation,
  useDeleteStickyNoteMutation,
  useGetNotificationsQuery,
  useGetNotificationUnreadCountQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
  useDeleteNotificationMutation,
  useGetUsersQuery,
  useGetLeadSourcesQuery,
  useCreateLeadSourceMutation,
  useGetDealCategoriesQuery,
  useCreateDealCategoryMutation,
  useGetClientCategoriesQuery,
  useCreateClientCategoryMutation,
  useGetClientSubCategoriesQuery,
  useCreateClientSubCategoryMutation,
  useGetPipelinesQuery,
  useGetStagesQuery,
  useGetSalutationsQuery,
  useGetGendersQuery,
  useGetLanguagesQuery,
  useGetCountriesQuery,
  useGetCurrenciesQuery,
  useGetUnitTypesQuery,
  useGetPaymentGatewaysQuery,
  useGetCreditNoteReasonsQuery,
  useGetTaskPrioritiesQuery,
  useGetProjectStatusesQuery,
} = api;
