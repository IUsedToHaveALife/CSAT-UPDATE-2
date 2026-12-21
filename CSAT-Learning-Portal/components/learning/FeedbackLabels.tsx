import type {FeedbackLabel} from '@/lib/attendance-labels';

export function FeedbackLabels({labels,name}:{labels:FeedbackLabel[];name:string}){
 if(!labels.length)return null;
 return <ul className="parent-feedback-labels" aria-label={name}>
   {labels.map(({tone,text})=><li key={text} data-tone={tone}>{text}</li>)}
 </ul>;
}
