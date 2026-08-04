import { useNavigate, useParams } from 'react-router-dom';
import Header from '../../shared/components/Header';
import ProjectForm from './ProjectForm';

export default function ProjectFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const projectId = id ? Number(id) : undefined;
  const isEdit = Boolean(projectId);
  const goBack = () => navigate('/work/projects');

  return (
    <>
      <Header
        title={isEdit ? 'Edit Project' : 'Add Project'}
        breadcrumb={isEdit ? 'Projects • Edit' : 'Projects • Add Project'}
      />
      <div className="page-body">
        <ProjectForm id={projectId} onClose={goBack} onSaved={goBack} />
      </div>
    </>
  );
}
