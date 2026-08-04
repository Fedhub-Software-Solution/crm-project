-- ============================================================
-- FedHub CRM - Seed data
-- Run AFTER schema.sql:  psql -U postgres -d fhs_crm -f seed.sql
-- ============================================================

-- Users -------------------------------------------------------
-- Default admin: info@fedhubsoftware.com / Password@123
INSERT INTO users (name, email, password_hash, role, designation, avatar_url) VALUES
    ('FedHub Admin', 'info@fedhubsoftware.com', '$2b$10$gYWJw3j/Hb/uYlqp5Ju42.XvMr8EjS7HIXPOtndpAjhpGgeTigbFm', 'admin', 'Administrator', NULL);

-- Lead sources ------------------------------------------------
INSERT INTO lead_sources (name) VALUES
    ('Google'), ('Referral'), ('Facebook'), ('LinkedIn'), ('Cold Call');

-- Deal categories ---------------------------------------------
INSERT INTO deal_categories (name) VALUES
    ('Use Case'), ('Software'), ('Services'), ('Hardware'), ('Consulting');

-- Client categories -------------------------------------------
INSERT INTO client_categories (name) VALUES
    ('Enterprise'), ('SMB'), ('Startup'), ('Agency'), ('Individual');

INSERT INTO client_sub_categories (category_id, name) VALUES
    (1, 'Fortune 500'), (1, 'Mid-Market'),
    (2, 'Retail'), (2, 'Services'),
    (3, 'SaaS'), (3, 'Marketplace'),
    (4, 'Digital'), (4, 'Creative'),
    (5, 'Freelancer'), (5, 'Consultant');

-- Pipelines + stages ------------------------------------------
INSERT INTO pipelines (name, is_default) VALUES ('Sales Pipeline', true);

INSERT INTO deal_stages (pipeline_id, name, color, sort_order) VALUES
    (1, 'Generated',            '#facc15', 1),
    (1, 'Initial Contact',      '#38bdf8', 2),
    (1, 'Schedule Appointment', '#22c55e', 3),
    (1, 'Proposal Sent',        '#fb923c', 4),
    (1, 'Won',                  '#16a34a', 5),
    (1, 'Lost',                 '#ef4444', 6);

-- Shared lookups ----------------------------------------------
INSERT INTO salutations (name, sort_order) VALUES
    ('Mr', 1), ('Mrs', 2), ('Miss', 3), ('Dr', 4), ('Sir', 5), ('Madam', 6);
INSERT INTO genders (name, sort_order) VALUES
    ('Male', 1), ('Female', 2), ('Other', 3);
INSERT INTO languages (name, sort_order) VALUES
    ('English', 1), ('Hindi', 2), ('Arabic', 3), ('Spanish', 4),
    ('French', 5), ('German', 6);
INSERT INTO currencies (code, symbol, name, sort_order) VALUES
    ('USD', '$', 'US Dollar', 1), ('INR', '₹', 'Indian Rupee', 2),
    ('EUR', '€', 'Euro', 3), ('GBP', '£', 'British Pound', 4);
INSERT INTO unit_types (name, sort_order) VALUES
    ('Pcs', 1), ('Hour', 2), ('Day', 3), ('Month', 4), ('Year', 5), ('Kg', 6), ('Box', 7);
INSERT INTO payment_gateways (name, sort_order) VALUES
    ('Bank Transfer', 1), ('Cash', 2), ('Cheque', 3), ('Online', 4),
    ('Offline Payment', 5), ('Stripe', 6), ('PayPal', 7);
INSERT INTO credit_note_reasons (name, sort_order) VALUES
    ('Product Returned', 1), ('Order Cancelled', 2), ('Pricing Adjustment', 3), ('Other', 4);
INSERT INTO task_priorities (name, sort_order) VALUES
    ('Low', 1), ('Medium', 2), ('High', 3);
INSERT INTO project_statuses (name, sort_order) VALUES
    ('not started', 1), ('in progress', 2), ('on hold', 3), ('canceled', 4), ('finished', 5);
INSERT INTO countries (name, dial_code, sort_order) VALUES
    ('Afghanistan', '+93', 1), ('Australia', '+61', 2), ('Canada', '+1', 3),
    ('India', '+91', 4), ('United Arab Emirates', '+971', 5),
    ('United Kingdom', '+44', 6), ('United States', '+1', 7);

-- Sticky notes ------------------------------------------------
INSERT INTO sticky_notes (user_id, note, color) VALUES
    (1, 'Welcome to FedHub CRM sticky notes.', '#3b82f6');

-- Contract types ----------------------------------------------
INSERT INTO contract_types (name) VALUES
    ('Service Agreement'),
    ('NDA'),
    ('Maintenance'),
    ('License Agreement'),
    ('Partnership');

-- Project lookups ---------------------------------------------
INSERT INTO project_categories (name) VALUES
    ('Software'), ('Marketing'), ('Design'), ('Consulting'), ('Internal');

INSERT INTO project_labels (name, color) VALUES
    ('High Priority', '#ef4444'),
    ('Urgent', '#f97316'),
    ('Client Work', '#3b82f6'),
    ('Internal', '#8b5cf6');

INSERT INTO project_departments (name) VALUES
    ('Engineering'), ('Sales'), ('Marketing'), ('HR'), ('Finance'), ('Operations');

INSERT INTO project_task_statuses (project_id, name, color, sort_order, is_system) VALUES
    (NULL, 'Incomplete', '#ef4444', 1, true),
    (NULL, 'To Do', '#eab308', 2, true),
    (NULL, 'Doing', '#3b82f6', 3, true),
    (NULL, 'Completed', '#22c55e', 4, true),
    (NULL, 'Waiting for Approval', '#a855f7', 5, true);

INSERT INTO task_categories (name) VALUES
    ('Bug'), ('Feature'), ('Improvement'), ('Research'), ('Support');
