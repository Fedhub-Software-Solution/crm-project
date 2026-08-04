-- ============================================================
-- FedHub CRM - Seed data
-- Run AFTER schema.sql:  psql -U postgres -d fhs_crm -f seed.sql
-- ============================================================

-- Users -------------------------------------------------------
-- Default admin: info@fedhubsoftware.com / Password@123
INSERT INTO users (name, email, password_hash, role, designation, avatar_url) VALUES
    ('FedHub Admin', 'info@fedhubsoftware.com', '$2b$10$gYWJw3j/Hb/uYlqp5Ju42.XvMr8EjS7HIXPOtndpAjhpGgeTigbFm', 'admin', 'Administrator', NULL)
ON CONFLICT (email) DO NOTHING;

-- Lead sources ------------------------------------------------
INSERT INTO lead_sources (name) VALUES
    ('Google'), ('Referral'), ('Facebook'), ('LinkedIn'), ('Cold Call')
ON CONFLICT (name) DO NOTHING;

-- Deal categories ---------------------------------------------
INSERT INTO deal_categories (name) VALUES
    ('Use Case'), ('Software'), ('Services'), ('Hardware'), ('Consulting')
ON CONFLICT (name) DO NOTHING;

-- Client categories -------------------------------------------
INSERT INTO client_categories (name) VALUES
    ('Enterprise'), ('SMB'), ('Startup'), ('Agency'), ('Individual')
ON CONFLICT (name) DO NOTHING;

INSERT INTO client_sub_categories (category_id, name)
SELECT c.id, v.name
FROM (VALUES
    ('Enterprise', 'Fortune 500'), ('Enterprise', 'Mid-Market'),
    ('SMB', 'Retail'), ('SMB', 'Services'),
    ('Startup', 'SaaS'), ('Startup', 'Marketplace'),
    ('Agency', 'Digital'), ('Agency', 'Creative'),
    ('Individual', 'Freelancer'), ('Individual', 'Consultant')
) AS v(category_name, name)
JOIN client_categories c ON c.name = v.category_name
WHERE NOT EXISTS (
  SELECT 1 FROM client_sub_categories s WHERE s.category_id = c.id AND s.name = v.name
);

-- Pipelines + stages ------------------------------------------
INSERT INTO pipelines (name, is_default)
SELECT 'Sales Pipeline', true
WHERE NOT EXISTS (SELECT 1 FROM pipelines WHERE name = 'Sales Pipeline');

INSERT INTO deal_stages (pipeline_id, name, color, sort_order)
SELECT p.id, v.name, v.color, v.sort_order
FROM pipelines p
CROSS JOIN (VALUES
    ('Generated',            '#facc15', 1),
    ('Initial Contact',      '#38bdf8', 2),
    ('Schedule Appointment', '#22c55e', 3),
    ('Proposal Sent',        '#fb923c', 4),
    ('Won',                  '#16a34a', 5),
    ('Lost',                 '#ef4444', 6)
) AS v(name, color, sort_order)
WHERE p.name = 'Sales Pipeline'
  AND NOT EXISTS (
    SELECT 1 FROM deal_stages s WHERE s.pipeline_id = p.id AND s.name = v.name
  );

-- Shared lookups (idempotent — migration 024 may already seed these)
INSERT INTO salutations (name, sort_order) VALUES
    ('Mr', 1), ('Mrs', 2), ('Miss', 3), ('Dr', 4), ('Sir', 5), ('Madam', 6)
ON CONFLICT (name) DO NOTHING;
INSERT INTO genders (name, sort_order) VALUES
    ('Male', 1), ('Female', 2), ('Other', 3)
ON CONFLICT (name) DO NOTHING;
INSERT INTO languages (name, sort_order) VALUES
    ('English', 1), ('Hindi', 2), ('Arabic', 3), ('Spanish', 4),
    ('French', 5), ('German', 6)
ON CONFLICT (name) DO NOTHING;
INSERT INTO currencies (code, symbol, name, sort_order) VALUES
    ('USD', '$', 'US Dollar', 1), ('INR', '₹', 'Indian Rupee', 2),
    ('EUR', '€', 'Euro', 3), ('GBP', '£', 'British Pound', 4)
ON CONFLICT (code) DO NOTHING;
INSERT INTO unit_types (name, sort_order) VALUES
    ('Pcs', 1), ('Hour', 2), ('Day', 3), ('Month', 4), ('Year', 5), ('Kg', 6), ('Box', 7)
ON CONFLICT (name) DO NOTHING;
INSERT INTO payment_gateways (name, sort_order) VALUES
    ('Bank Transfer', 1), ('Cash', 2), ('Cheque', 3), ('Online', 4),
    ('Offline Payment', 5), ('Stripe', 6), ('PayPal', 7)
ON CONFLICT (name) DO NOTHING;
INSERT INTO credit_note_reasons (name, sort_order) VALUES
    ('Product Returned', 1), ('Order Cancelled', 2), ('Pricing Adjustment', 3), ('Other', 4)
ON CONFLICT (name) DO NOTHING;
INSERT INTO task_priorities (name, sort_order) VALUES
    ('Low', 1), ('Medium', 2), ('High', 3)
ON CONFLICT (name) DO NOTHING;
INSERT INTO project_statuses (name, sort_order) VALUES
    ('not started', 1), ('in progress', 2), ('on hold', 3), ('canceled', 4), ('finished', 5)
ON CONFLICT (name) DO NOTHING;
INSERT INTO countries (name, dial_code, sort_order) VALUES
    ('Afghanistan', '+93', 1), ('Australia', '+61', 2), ('Canada', '+1', 3),
    ('India', '+91', 4), ('United Arab Emirates', '+971', 5),
    ('United Kingdom', '+44', 6), ('United States', '+1', 7)
ON CONFLICT (name) DO NOTHING;

-- Sticky notes ------------------------------------------------
INSERT INTO sticky_notes (user_id, note, color)
SELECT u.id, 'Welcome to FedHub CRM sticky notes.', '#3b82f6'
FROM users u
WHERE u.email = 'info@fedhubsoftware.com'
  AND NOT EXISTS (
    SELECT 1 FROM sticky_notes sn WHERE sn.user_id = u.id AND sn.note = 'Welcome to FedHub CRM sticky notes.'
  );

-- Contract types ----------------------------------------------
INSERT INTO contract_types (name) VALUES
    ('Service Agreement'),
    ('NDA'),
    ('Maintenance'),
    ('License Agreement'),
    ('Partnership')
ON CONFLICT (name) DO NOTHING;

-- Project lookups ---------------------------------------------
INSERT INTO project_categories (name) VALUES
    ('Software'), ('Marketing'), ('Design'), ('Consulting'), ('Internal')
ON CONFLICT (name) DO NOTHING;

INSERT INTO project_labels (name, color) VALUES
    ('High Priority', '#ef4444'),
    ('Urgent', '#f97316'),
    ('Client Work', '#3b82f6'),
    ('Internal', '#8b5cf6')
ON CONFLICT (name) DO NOTHING;

INSERT INTO project_departments (name) VALUES
    ('Engineering'), ('Sales'), ('Marketing'), ('HR'), ('Finance'), ('Operations')
ON CONFLICT (name) DO NOTHING;

INSERT INTO project_task_statuses (project_id, name, color, sort_order, is_system)
SELECT NULL, v.name, v.color, v.sort_order, true
FROM (VALUES
    ('Incomplete', '#ef4444', 1),
    ('To Do', '#eab308', 2),
    ('Doing', '#3b82f6', 3),
    ('Completed', '#22c55e', 4),
    ('Waiting for Approval', '#a855f7', 5)
) AS v(name, color, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM project_task_statuses s WHERE s.project_id IS NULL AND s.name = v.name
);

INSERT INTO task_categories (name) VALUES
    ('Bug'), ('Feature'), ('Improvement'), ('Research'), ('Support')
ON CONFLICT (name) DO NOTHING;
