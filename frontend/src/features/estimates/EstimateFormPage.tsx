import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import EstimateForm from './EstimateForm';

export default function EstimateFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const estimateId = id ? Number(id) : undefined;
  const isEdit = Boolean(estimateId);
  const goBack = () => navigate('/finance/estimates');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Estimate' : 'Create Estimate'}
        breadcrumb={isEdit ? 'Estimates • Edit' : 'Estimates • Create Estimate'}
      />
      <div className="page-body">
        <EstimateForm
          id={estimateId}
          onClose={goBack}
          onSaved={goBack}
        />
      </div>
    </>
  );
}
