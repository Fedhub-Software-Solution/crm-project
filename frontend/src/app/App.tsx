import { Routes, Route, Navigate, Outlet, useLocation, type Location } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectCurrentUser, selectIsAuthenticated } from '../features/auth';
import { canAccessPath } from '../shared/auth/roles';
import Layout from '../shared/components/Layout';
import { Login } from '../features/auth';
import { Dashboard } from '../features/dashboard';
import { LeadContacts, LeadDetail } from '../features/leads';
import { Deals, DealDetail } from '../features/deals';
import { ClientDetail, Clients } from '../features/clients';
import { Contracts, ContractDetail, ContractFormPage } from '../features/contracts';
import { Projects, ProjectFormPage, ProjectDetail } from '../features/projects';
import { Tasks, TaskFormPage, TaskDetail } from '../features/tasks';
import { Proposals, ProposalFormPage, ProposalDetail } from '../features/proposals';
import { Estimates, EstimateFormPage, EstimateDetail } from '../features/estimates';
import { Invoices, InvoiceFormPage, InvoiceDetail } from '../features/invoices';
import { Payments, PaymentFormPage, PaymentDetail, BulkPaymentForm } from '../features/payments';
import { Expenses, ExpenseFormPage, ExpenseDetail } from '../features/expenses';
import {
  BankAccounts,
  BankAccountFormPage,
  BankAccountDetail,
  BankTransactionForm,
} from '../features/bank-accounts';
import { CreditNotes, CreditNoteFormPage, CreditNoteDetail } from '../features/credit-notes';
import { Events, EventFormPage, MyCalendar } from '../features/events';
import { TaskReport, FinanceReport, ExpenseReport, DealReport } from '../features/reports';
import { SettingsLayout, CompanySettings, BusinessAddress, ProfileSettings, UsersSettings } from '../features/settings';
import { NotificationsPage } from '../features/notifications';
import Placeholder from '../shared/components/Placeholder';
import type { ReactNode } from 'react';

interface AuthGateProps {
  children: ReactNode;
}

function RequireAuth({ children }: AuthGateProps) {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const location: Location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

function RequirePathAccess() {
  const user = useSelector(selectCurrentUser);
  const location = useLocation();
  // Settings sub-routes are enforced inside SettingsLayout
  if (location.pathname.startsWith('/settings')) {
    return <Outlet />;
  }
  if (!canAccessPath(user?.role, location.pathname)) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

function RedirectIfAuthed({ children }: AuthGateProps) {
  const isAuthenticated = useSelector(selectIsAuthenticated);
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <RedirectIfAuthed>
            <Login />
          </RedirectIfAuthed>
        }
      />

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route element={<RequirePathAccess />}>
          <Route index element={<Dashboard />} />

          <Route path="leads" element={<LeadContacts />} />
          <Route path="leads/new" element={<Navigate to="/leads" replace />} />
          <Route path="leads/:id" element={<LeadDetail />} />

          <Route path="deals" element={<Deals />} />
          <Route path="deals/new" element={<Navigate to="/deals" replace />} />
          <Route path="deals/:id" element={<DealDetail />} />
          <Route path="deals/:id/edit" element={<Navigate to="/deals" replace />} />

          <Route path="clients" element={<Clients />} />
          <Route path="clients/new" element={<Navigate to="/clients" replace />} />
          <Route path="clients/:id" element={<ClientDetail />} />

          <Route path="work/contracts" element={<Contracts />} />
          <Route path="work/contracts/create" element={<ContractFormPage />} />
          <Route path="work/contracts/:id/edit" element={<ContractFormPage />} />
          <Route path="work/contracts/:id" element={<ContractDetail />} />
          <Route path="work/projects" element={<Projects />} />
          <Route path="work/projects/create" element={<ProjectFormPage />} />
          <Route path="work/projects/:id/edit" element={<ProjectFormPage />} />
          <Route path="work/projects/:id" element={<ProjectDetail />} />
          <Route path="work/tasks" element={<Tasks />} />
          <Route path="work/tasks/create" element={<TaskFormPage />} />
          <Route path="work/tasks/:id/edit" element={<TaskFormPage />} />
          <Route path="work/tasks/:id" element={<TaskDetail />} />

          <Route path="finance/proposals" element={<Proposals />} />
          <Route path="finance/proposals/create" element={<ProposalFormPage />} />
          <Route path="finance/proposals/:id/edit" element={<ProposalFormPage />} />
          <Route path="finance/proposals/:id" element={<ProposalDetail />} />
          <Route path="finance/estimates" element={<Estimates />} />
          <Route path="finance/estimates/create" element={<EstimateFormPage />} />
          <Route path="finance/estimates/:id/edit" element={<EstimateFormPage />} />
          <Route path="finance/estimates/:id" element={<EstimateDetail />} />
          <Route path="finance/invoices" element={<Invoices />} />
          <Route path="finance/invoices/create" element={<InvoiceFormPage />} />
          <Route path="finance/invoices/:id/edit" element={<InvoiceFormPage />} />
          <Route path="finance/invoices/:id" element={<InvoiceDetail />} />
          <Route path="finance/payments" element={<Payments />} />
          <Route path="finance/payments/create" element={<PaymentFormPage />} />
          <Route path="finance/payments/bulk" element={<BulkPaymentForm />} />
          <Route path="finance/payments/:id/edit" element={<PaymentFormPage />} />
          <Route path="finance/payments/:id" element={<PaymentDetail />} />
          <Route path="finance/credit-notes" element={<CreditNotes />} />
          <Route path="finance/credit-notes/create" element={<CreditNoteFormPage />} />
          <Route path="finance/credit-notes/:id/edit" element={<CreditNoteFormPage />} />
          <Route path="finance/credit-notes/:id" element={<CreditNoteDetail />} />
          <Route path="finance/expenses" element={<Expenses />} />
          <Route path="finance/expenses/create" element={<ExpenseFormPage />} />
          <Route path="finance/expenses/:id/edit" element={<ExpenseFormPage />} />
          <Route path="finance/expenses/:id" element={<ExpenseDetail />} />
          <Route path="finance/bank-accounts" element={<BankAccounts />} />
          <Route path="finance/bank-accounts/create" element={<BankAccountFormPage />} />
          <Route path="finance/bank-accounts/:id/edit" element={<BankAccountFormPage />} />
          <Route path="finance/bank-accounts/:id/deposit" element={<BankTransactionForm mode="deposit" />} />
          <Route path="finance/bank-accounts/:id/withdraw" element={<BankTransactionForm mode="withdraw" />} />
          <Route path="finance/bank-accounts/:id/transfer" element={<BankTransactionForm mode="transfer" />} />
          <Route path="finance/bank-accounts/:id" element={<BankAccountDetail />} />

          <Route path="calendar" element={<MyCalendar />} />
          <Route path="hr" element={<Placeholder title="HR" />} />
          <Route path="orders" element={<Placeholder title="Orders" />} />
          <Route path="tickets" element={<Placeholder title="Tickets" />} />
          <Route path="events" element={<Events />} />
          <Route path="events/create" element={<EventFormPage />} />
          <Route path="events/:id/edit" element={<EventFormPage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="reports/tasks" element={<TaskReport />} />
          <Route path="reports/finance" element={<FinanceReport />} />
          <Route path="reports/deals" element={<DealReport />} />
          <Route path="reports/expenses" element={<ExpenseReport />} />
          <Route path="settings" element={<SettingsLayout />}>
            <Route index element={<CompanySettings />} />
            <Route path="company" element={<CompanySettings />} />
            <Route path="business-address" element={<BusinessAddress />} />
            <Route path="users" element={<UsersSettings />} />
            <Route path="profile" element={<ProfileSettings />} />
          </Route>
          <Route path="*" element={<Placeholder title="Not Found" />} />
        </Route>
      </Route>
    </Routes>
  );
}
