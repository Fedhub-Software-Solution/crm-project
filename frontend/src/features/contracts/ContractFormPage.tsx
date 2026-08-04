import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ContractForm from './ContractForm';

export default function ContractFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const contractId = id ? Number(id) : undefined;
  const isEdit = Boolean(contractId);

  const goBack = () => navigate('/work/contracts');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Contract' : 'Add Contract'}
        breadcrumb={isEdit ? `Contracts • Edit` : 'Contracts • Add Contract'}
      />
      <div className="page-body">
        <ContractForm
          id={contractId}
          onClose={goBack}
          onSaved={() => goBack()}
        />
      </div>
    </>
  );
}
