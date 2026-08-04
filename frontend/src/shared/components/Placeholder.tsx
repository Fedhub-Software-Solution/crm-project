import Header from './Header';

interface PlaceholderProps {
  title: string;
}

export default function Placeholder({ title }: PlaceholderProps) {
  return (
    <>
      <Header title={title} breadcrumb={title} />
      <div className="page-body">
        <div className="card">
          <div className="card-body">
            <div className="empty-state">
              <h3>{title}</h3>
              <p>This module is part of the FedHub CRM theme scaffold and is ready to be built out.</p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
