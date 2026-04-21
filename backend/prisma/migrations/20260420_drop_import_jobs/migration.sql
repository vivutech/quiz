-- Gỡ tính năng import_jobs (không còn dùng)
DELETE FROM "role_permissions"
WHERE "permission_id" IN (SELECT "id" FROM "permissions" WHERE "key" LIKE 'importJobs:%');
DELETE FROM "permissions" WHERE "key" LIKE 'importJobs:%';

DROP TABLE IF EXISTS "import_jobs";
DROP TYPE IF EXISTS "import_job_status";
