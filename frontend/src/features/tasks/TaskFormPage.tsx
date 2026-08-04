import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import TaskForm from './TaskForm';

export default function TaskFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const taskId = id ? Number(id) : undefined;
  const isEdit = Boolean(taskId);
  const goBack = () => navigate('/work/tasks');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Task' : 'Add Task'}
        breadcrumb={isEdit ? 'Tasks • Edit' : 'Tasks • Add Task'}
      />
      <div className="page-body">
        <TaskForm
          id={taskId}
          onClose={goBack}
          onSaved={(opts) => {
            if (!opts?.addMore) goBack();
          }}
        />
      </div>
    </>
  );
}
