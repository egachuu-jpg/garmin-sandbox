// Keys must match the base tool names in COACH_TOOLS (lib/mcp-client.ts) or the
// synthetic tools in lib/coach-tools.ts. Anything missing falls back to a
// tidied version of the raw name.
const TOOL_LABELS: Record<string, string> = {
  // Synthetic (app) tools
  remember: 'Coach memory',
  suggest_route: 'Route suggestions',
  // Activities
  get_activities: 'Activities',
  get_activities_by_date: 'Activities',
  get_activity: 'Activity detail',
  get_activity_splits: 'Splits',
  get_activity_weather: 'Activity weather',
  get_activity_hr_in_timezones: 'Time in HR zones',
  // Training metrics
  get_training_readiness: 'Training readiness',
  get_morning_training_readiness: 'Training readiness',
  get_hrv_data: 'HRV',
  get_hrv_trend: 'HRV trend',
  get_vo2max_trend: 'VO2 max',
  get_training_load_trend: 'Training load',
  get_cycling_ftp: 'Cycling FTP',
  get_personal_record: 'Personal records',
  get_fitnessage_data: 'Fitness age',
  // Recovery / wellness
  get_sleep_data: 'Sleep',
  get_sleep_summary: 'Sleep',
  get_rhr_day: 'Resting HR',
  get_heart_rates_summary: 'Heart rate',
  get_stress_summary: 'Stress',
  get_stats: 'Daily stats',
  get_steps_data: 'Steps',
  get_spo2_data: 'Blood oxygen',
  // Workouts
  get_workout_by_id: 'Workout detail',
  upload_workout: 'Create workout',
  // Gear / weight
  get_gear: 'Gear',
  get_daily_weigh_ins: 'Weigh-ins',
};

export function toolLabel(fullName: string): string {
  const name = fullName.split('__').pop() ?? fullName;
  const known = TOOL_LABELS[name];
  if (known) return known;
  const words = name.replace(/^get_/, '').replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
