import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import InvoiceForm from './InvoiceForm';

export default function InvoiceFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const invoiceId = id ? Number(id) : undefined;
  const isEdit = Boolean(invoiceId);
  const goBack = () => navigate('/finance/invoices');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Invoice' : 'Create Invoice'}
        breadcrumb={isEdit ? 'Invoices • Edit' : 'Invoices • Create Invoice'}
      />
      <div className="page-body">
        <InvoiceForm id={invoiceId} onClose={goBack} onSaved={goBack} />
      </div>
    </>
  );
}
