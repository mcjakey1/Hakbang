const sections=[
 {title:'Prepare your workspace',steps:['Place the microscope diagram and a sheet of paper in front of you.','Write “Microscope observations” at the top of your paper.']},
 {title:'Explore the microscope',steps:['Locate the eyepiece at the top of the diagram.','Trace the curved arm from the body of the microscope to its base.','Find the flat stage below the objective lenses.']},
 {title:'Record your observations',steps:['Sketch the microscope on your paper.','Label the eyepiece, arm, stage, and base on your sketch.','Compare your sketch with the diagram and circle any part you want to ask your instructor about.']}];
const materials=['Microscope diagram (on screen)','Sheet of paper','Pencil'];

export const sample={title:'Meet the microscope',materials,tasks:sections.flatMap(s=>s.steps.map((text,i)=>({text,source:text,ref:s.title+' · '+(i+1)})))};