import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import EventForm from './EventForm';

export default function EventFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const eventId = id ? Number(id) : undefined;
  const isEdit = Boolean(eventId);
  const goBack = () => navigate('/events');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Event' : 'Add Event'}
        breadcrumb={isEdit ? 'Events • Edit' : 'Home • Events • Add'}
      />
      <div className="page-body">
        <EventForm id={eventId} onClose={goBack} onSaved={goBack} />
      </div>
    </>
  );
}
