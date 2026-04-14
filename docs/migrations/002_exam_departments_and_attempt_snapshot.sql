-- Exam ↔ Department (nhiều đơn vị), giới hạn lượt, cửa sổ thời gian, snapshot đơn vị trên lượt thi.

CREATE TABLE IF NOT EXISTS exam_departments (
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  PRIMARY KEY (exam_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_departments_department ON exam_departments(department_id);

ALTER TABLE exams ADD COLUMN IF NOT EXISTS max_attempts_per_user INTEGER;
ALTER TABLE exams ADD COLUMN IF NOT EXISTS available_from TIMESTAMPTZ;
ALTER TABLE exams ADD COLUMN IF NOT EXISTS available_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_exams_available_from ON exams(available_from);
CREATE INDEX IF NOT EXISTS idx_exams_available_until ON exams(available_until);

ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS department_id_at_attempt UUID REFERENCES departments(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_exam_attempts_dept_snapshot ON exam_attempts(department_id_at_attempt);
