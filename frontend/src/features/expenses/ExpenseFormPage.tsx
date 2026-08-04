import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ExpenseForm from './ExpenseForm';

export default function ExpenseFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const expenseId = id ? Number(id) : undefined;
  const isEdit = Boolean(expenseId);
  const goBack = () => navigate('/finance/expenses');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Expense' : 'Add Expense'}
        breadcrumb={isEdit ? 'Expenses • Edit' : 'Expenses • Add Expense'}
      />
      <div className="page-body">
        <ExpenseForm id={expenseId} onClose={goBack} onSaved={goBack} />
      </div>
    </>
  );
}
