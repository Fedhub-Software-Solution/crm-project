import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import BankAccountForm from './BankAccountForm';

export default function BankAccountFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const accountId = id ? Number(id) : undefined;
  const isEdit = Boolean(accountId);
  const goBack = () => navigate('/finance/bank-accounts');

  return (
    <>
      <Header
        title="Bank Account"
        breadcrumb={isEdit ? 'Bank Accounts • Edit' : 'Bank Accounts • Add Bank Account'}
      />
      <div className="page-body">
        <BankAccountForm id={accountId} onClose={goBack} onSaved={goBack} />
      </div>
    </>
  );
}
