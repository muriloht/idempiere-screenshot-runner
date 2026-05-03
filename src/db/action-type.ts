export function actionTypeCaseSql(actionExpr: string, elseValue: string): string {
  return `
    case ${actionExpr}
      when 'W' then 'Window'
      when 'P' then 'Process'
      when 'R' then 'Report'
      when 'X' then 'Form'
      when 'F' then 'Workflow'
      when 'T' then 'Task'
      when 'I' then 'Info'
      else ${elseValue}
    end
  `;
}
