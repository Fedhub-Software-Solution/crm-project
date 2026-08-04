import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ProposalForm from './ProposalForm';

export default function ProposalFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const proposalId = id ? Number(id) : undefined;
  const isEdit = Boolean(proposalId);
  const goBack = () => navigate('/finance/proposals');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Proposal' : 'Create Proposal'}
        breadcrumb={isEdit ? 'Proposals • Edit' : 'Proposals • Create Proposal'}
      />
      <div className="page-body">
        <ProposalForm
          id={proposalId}
          onClose={goBack}
          onSaved={goBack}
        />
      </div>
    </>
  );
}
