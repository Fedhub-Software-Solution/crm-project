import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import PaymentForm from './PaymentForm';

export default function PaymentFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const paymentId = id ? Number(id) : undefined;
  const isEdit = Boolean(paymentId);
  const goBack = () => navigate('/finance/payments');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Payment' : 'Add Payment'}
        breadcrumb={isEdit ? 'Payments • Edit' : 'Payments • Add Payment'}
      />
      <div className="page-body">
        <PaymentForm id={paymentId} onClose={goBack} onSaved={goBack} />
      </div>
    </>
  );
}
