// Called only after a successful RPC, before acknowledging the write to the browser.
function needsCheckpoint(method, input) {
  switch (method) {
    case 'reconcile_email': return input.p_kind === 'review';
    case 'tutor_publication':
      return ['draft', 'publish', 'copy'].includes(input.p_action);
    case 'course_progress':
    case 'class_course':
      return !['read', 'preview', 'baseline'].includes(input.p_input?.action);
    case 'class_week': return input.p_slots != null;
    case 'peer_profile': return input.p_change != null;
    case 'path_benchmarks': return input.p_levels != null;
    default:
      return ['tutor_record_receipt', 'save_tutor_profile', 'admin_learning_settings', 'finish_account_removal', 'manage_class',
        'save_student_review', 'admin_review_followup', 'parent_mark_read', 'record_learning_progress'].includes(method);
  }
}
async function snapshot(db) {
  await db.exec('reset role');
  // Flush PostgreSQL sequence counters before exporting the in-memory filesystem.
  await db.exec('checkpoint');
  return db.dumpDataDir('gzip');
}
module.exports = { needsCheckpoint, snapshot };
