'use client';
import { useEffect, useState } from 'react';
import type { CalendarRange } from '@/lib/calendar';
import { createClient } from '@/lib/supabase/client';
import { postBusiness } from '@/lib/business-client';
import type { billingPresentation, BillingPayment } from '../report';
import { useAlert, useConfirm } from '@/components/ui/use-dialog';
import { BillingHeader } from './BillingHeader';
import { BillingControls } from './BillingControls';
import { StudentTuitionTable } from './StudentTuitionTable';
import { TutorSalaryTable } from './TutorSalaryTable';
import { BillingLedgerTools } from './BillingLedgerTools';
type Stats = ReturnType<typeof billingPresentation>;
import s from './Period.module.css';
import { FinancialHistory } from './FinancialHistory';
export default function BillingPageClient({ initialRange,initialPeriod }: { initialRange: CalendarRange;initialPeriod?:string }) {
  const [viewMode,setViewMode]=useState<'preview'|'historical'>(initialPeriod===undefined?'preview':'historical');
  const [activeSection,setActiveSection]=useState<'students'|'tutors'>('students');
  const [startDate,setStartDate]=useState(initialRange.startDate),[endDate,setEndDate]=useState(initialRange.endDate);
  const [historicalPeriods,setHistoricalPeriods]=useState<string[]>([]),[selectedHistoricalPeriod,setSelectedHistoricalPeriod]=useState(initialPeriod||'');
  const [stats,setStats]=useState<Stats|null>(null),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState('');
  const [generating,setGenerating]=useState(false),[isBillingDialogOpen,setIsBillingDialogOpen]=useState(false);
  const [dueOn,setDueOn]=useState('');
  const [billingPeriodName,setBillingPeriodName]=useState(''),[revision,setRevision]=useState(0);
  const {alert:showAlert,AlertDialog}=useAlert(),{confirm,ConfirmDialog}=useConfirm();
  const history = initialPeriod !== undefined;
  const payments=stats?.payments??[];
  const [periodError, setPeriodError] = useState('');
  const [loadingPeriods, setLoadingPeriods] = useState(true);
  function selectPeriod(label: string) {
    if (!label || label === selectedHistoricalPeriod) return;
    setStats(null);
    setSelectedHistoricalPeriod(label);
    if (history) {
      const url = new URL(window.location.href);
      url.searchParams.set('period', label);
      window.history.replaceState(null, '', url);
    }
  }
  useEffect(()=>{
    let active=true;
    setPeriodError('');
    setLoadingPeriods(true);
    createClient().rpc('get_unique_billing_periods').then(({data,error})=>{
      if(!active)return;
      setLoadingPeriods(false);
      if(error){setPeriodError(error.message);return;}
      const periods=(data??[]).map((p:{billing_period:string})=>p.billing_period);
      setHistoricalPeriods(periods);setSelectedHistoricalPeriod(old=>old||periods[0]||'');
    });
    return()=>{active=false;};
  },[revision]);
  useEffect(()=>{
    let active=true;setLoading(true);setLoadError('');setStats(null);
    if(viewMode==='historical'&&!selectedHistoricalPeriod){setLoading(false);return;}
    const params=viewMode==='preview'?new URLSearchParams({startDate,endDate}):new URLSearchParams({billingPeriod:selectedHistoricalPeriod});
    fetch('/api/admin/billing/stats?'+params).then(async response=>{
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(active)setStats(data);
    }).catch(error=>{if(active)setLoadError(error.message);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[viewMode,startDate,endDate,selectedHistoricalPeriod,revision]);
  async function handleMarkAsPaid(id:string){
    const payment=payments.find(p=>p.payment_id===id);if(!payment||payment.balance===0)return;
    const refund=payment.balance<0;
    if(!await confirm({title:refund?'Xác nhận đã hoàn tiền?':'Xác nhận đã thu tiền?',description:'Số tiền: '+Math.abs(payment.balance).toLocaleString('vi-VN')+' đồng. Chỉ xác nhận sau khi đã thực hiện giao dịch.',confirmText:'Xác nhận'}))return;
    try{await postBusiness('/api/admin/billing/payments',{paymentId:id,expectedBalance:payment.balance,reason:refund?'Ghi nhận hoàn tiền':'Ghi nhận thu học phí'});setRevision(r=>r+1);}
    catch(error){await showAlert({title:'Không ghi nhận được giao dịch',description:(error as Error).message,variant:'error'});}
  }
  async function triggerBillingCron(){
    if(generating||loading||!stats||!billingPeriodName.trim())return;
    if(stats.zeroFeeAttendanceIds.length && !await confirm({title:'Xác nhận học phí 0 đồng',description:'Có '+stats.zeroFeeAttendanceIds.length+' lượt tính phí với đơn giá 0 đồng. Xác nhận đây là các lượt được miễn học phí trước khi chốt.',confirmText:'Xác nhận miễn học phí'}))return;
    setGenerating(true);
    try{
      const result=await postBusiness<{message:string;period_id?:string}>('/api/admin/billing/generate',{
        startDate,endDate,dueOn:dueOn||undefined,billingPeriod:billingPeriodName.trim(),previewToken:stats.previewToken,zeroFeeAttendanceIds:stats.zeroFeeAttendanceIds});
      await showAlert({title:'Kết quả chốt sổ',description:result.message,variant:'success'});
      if(result.period_id){setDueOn('');setSelectedHistoricalPeriod(billingPeriodName.trim());setViewMode('historical');}
      setIsBillingDialogOpen(false);setRevision(r=>r+1);
    }catch(error){await showAlert({title:'Chưa chốt sổ',description:(error as Error).message,variant:'error'});setRevision(r=>r+1);}
    finally{setGenerating(false);}
  }
  return <div className={history ? s.history : 'space-y-6'}>
    {initialPeriod!==undefined&&<FinancialHistory view="history" period={selectedHistoricalPeriod}/>}
    <AlertDialog/><ConfirmDialog/>
    {(loadError || periodError) && (
      <div role="alert" className="rounded border border-destructive p-3 text-destructive">
        {loadError || periodError} <button className="underline" onClick={()=>setRevision(r=>r+1)}>Tải lại</button>
      </div>
    )}
    {history && !selectedHistoricalPeriod && !periodError && <p>{loadingPeriods ? 'Đang tải danh sách kỳ…' : 'Chưa có kỳ hóa đơn đã chốt.'}</p>}
    <BillingHeader stats={stats} viewMode={viewMode} setViewMode={setViewMode} startDate={startDate} setStartDate={setStartDate}
      endDate={endDate} setEndDate={setEndDate} historicalPeriods={historicalPeriods} selectedHistoricalPeriod={selectedHistoricalPeriod}
      setSelectedHistoricalPeriod={selectPeriod} generating={generating||loading||!!loadError} isBillingDialogOpen={isBillingDialogOpen}
      setIsBillingDialogOpen={setIsBillingDialogOpen} dueOn={dueOn} setDueOn={setDueOn} billingPeriodName={billingPeriodName} setBillingPeriodName={setBillingPeriodName} triggerBillingCron={triggerBillingCron}/>
    {stats?.period?.source==='legacy'&&<p className="rounded border p-3 text-sm text-muted-foreground">Kỳ cũ được giữ nguyên. Học phí trên chứng từ: {stats.originalInvoiceTotal?.toLocaleString('vi-VN')} đồng; đối chiếu từ điểm danh hiện có: {stats.snapshotTuitionTotal.toLocaleString('vi-VN')} đồng. Sai lệch cần đối soát riêng.</p>}
    {history ? (
      <div className={s.tabs} role="group" aria-label="Nội dung kỳ">
        <button aria-pressed={activeSection==='students'} onClick={()=>setActiveSection('students')}>Học phí ({payments.length})</button>
        <button aria-pressed={activeSection==='tutors'} onClick={()=>setActiveSection('tutors')}>Lương ({stats?.tutorSalaryDetail?.length ?? stats?.tutorSalaries?.length ?? 0})</button>
      </div>
    ) : <BillingControls activeSection={activeSection} setActiveSection={setActiveSection} viewMode={viewMode} stats={stats} paymentsLength={payments.length}/> }
    {activeSection==='students'?<StudentTuitionTable key={selectedHistoricalPeriod} stats={stats} payments={payments} viewMode={viewMode} loading={loading}
      selectedHistoricalPeriod={selectedHistoricalPeriod} startDate={startDate} endDate={endDate} ITEMS_PER_PAGE={20} handleMarkAsPaid={handleMarkAsPaid}/>
      :<TutorSalaryTable key={selectedHistoricalPeriod} onUpdated={()=>setRevision(r=>r+1)} stats={stats} viewMode={viewMode} loading={loading} selectedHistoricalPeriod={selectedHistoricalPeriod} ITEMS_PER_PAGE={20}/>}
    {initialPeriod===undefined&&viewMode==='historical'&&stats&&<BillingLedgerTools key={selectedHistoricalPeriod} report={stats} payments={payments as BillingPayment[]} onUpdated={()=>setRevision(r=>r+1)}/>}
  </div>;
}
