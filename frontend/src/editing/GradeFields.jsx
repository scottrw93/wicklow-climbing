import { useState } from 'react';
import { gradeSystems, grades, technicalGrades } from '../guide/grades.js';
import { InlineEditor, Pencil } from './QuickEdit.jsx';

export function GradeFields({ initialType, grade = '', changeType = true }) {
  const [type, setType] = useState(initialType);
  const [main, technical] = type === initialType ? grade.split(' ') : [];
  return (
    <>
      {changeType && (
        <label>
          Climb type
          <select name="type" value={type} onChange={(event) => setType(event.target.value)}>
            {Object.keys(grades).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      )}
      <div key={type} className="grade-selects">
        <label>
          Grade · {gradeSystems[type]}
          <select name="grade" aria-label="Grade" required defaultValue={main ?? ''}>
            <option value="" disabled>
              Choose grade
            </option>
            {grades[type].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        {type === 'Trad' && (
          <label>
            Technical
            <select name="technical" aria-label="Technical grade" defaultValue={technical ?? ''}>
              <option value="">None</option>
              {technicalGrades.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        )}
      </div>
    </>
  );
}

export function GradeEditor({ entry, save, changeType = false }) {
  const label = changeType ? 'Climb type' : 'Grade';
  return (
    <InlineEditor
      label={label}
      className={changeType ? 'type-field' : 'grade-field'}
      preview={
        <>
          <span className="field-name">{label}</span>
          <Pencil />
          <span className="quick-value">{changeType ? entry.type : entry.grade}</span>
        </>
      }
      save={({ type = entry.type, grade, technical }) => {
        const value = technical ? grade + ' ' + technical : grade;
        if (value !== entry.grade || type !== entry.type) save({ type, grade: value });
      }}
    >
      <GradeFields initialType={entry.type} grade={entry.grade} changeType={changeType} />
    </InlineEditor>
  );
}
