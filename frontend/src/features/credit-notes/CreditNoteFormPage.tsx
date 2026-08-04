import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import CreditNoteForm from './CreditNoteForm';

export default function CreditNoteFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const noteId = id ? Number(id) : undefined;
  const isEdit = Boolean(noteId);
  const goBack = () => navigate('/finance/credit-notes');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Credit Note' : 'Add Credit Note'}
        breadcrumb={isEdit ? 'Credit Note • Edit' : 'Credit Note • Add'}
      />
      <div className="page-body">
        <CreditNoteForm id={noteId} onClose={goBack} onSaved={goBack} />
      </div>
    </>
  );
}
