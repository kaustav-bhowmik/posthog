/**
 * ============================================================
 *  TRENTA — PostHog Analytics Utility
 *  File: src/shared/utils/analytics.ts
 * ============================================================
 *
 *  DROP-IN analytics wrapper for the Trenta frontend.
 *  Covers all 36 custom events across every platform feature.
 *
 *  USAGE (inside any React component or service):
 *    import { analytics } from '@/shared/utils/analytics';
 *
 *    analytics.identify({ userId: '123', email: 'user@example.com', org_id: 'org_abc', org_name: 'Accorian' });
 *    analytics.auth.loggedIn('google');
 *    analytics.artifacts.uploaded({ file_type: 'pdf', file_size_mb: 2.5, file_count: 1 });
 *
 *  TIMING PATTERN (for duration_ms properties):
 *    const t0 = performance.now();
 *    // ... do the work ...
 *    const duration_ms = Math.round(performance.now() - t0);
 *
 * ============================================================
 */

import posthog from 'posthog-js';


// ─────────────────────────────────────────────────────────────────────────────
// 1. EVENT NAME CONSTANTS
// ─────────────────────────────────────────────────────────────────────────────

export const POSTHOG_EVENTS = {

  // ── Authentication ──────────────────────────────────────────────────────
  USER_SIGNED_UP:                       'user_signed_up',
  USER_LOGGED_IN:                       'user_logged_in',
  USER_LOGIN_FAILED:                    'user_login_failed',

  // ── Artifacts ────────────────────────────────────────────────────────────
  ARTIFACT_PAGE_VIEWED:                 'artifact_page_viewed',
  ARTIFACT_UPLOADED:                    'artifact_uploaded',
  ARTIFACT_PROCESSED:                   'artifact_processed',
  ARTIFACT_DELETED:                     'artifact_deleted',
  ARTIFACT_FILTERED:                    'artifact_filtered',
  ARTIFACT_SEARCHED:                    'artifact_searched',
  ARTIFACT_UPLOAD_ERROR:                'artifact_upload_error',

  // ── Consistency Check ─────────────────────────────────────────────────────
  CONSISTENCY_CHECK_VIEWED:             'consistency_check_viewed',
  CONSISTENCY_CHECK_FACT_CLICKED:       'consistency_check_fact_clicked',
  CONSISTENCY_CHECK_FILTERED:           'consistency_check_filtered',
  CONSISTENCY_CHECK_SEARCHED:           'consistency_check_searched',
  CONSISTENCY_CHECK_ERROR:              'consistency_check_error',

  // ── Ask a Question ────────────────────────────────────────────────────────
  ASK_QUESTION_SUBMITTED:               'ask_question_submitted',
  ASK_QUESTION_ANSWERED:                'ask_question_answered',
  ASK_QUESTION_CHAT_CREATED:            'ask_question_chat_created',
  ASK_QUESTION_CHAT_DELETED:            'ask_question_chat_deleted',
  ASK_QUESTION_CONTEXT_ADDED:           'ask_question_context_added',
  ASK_QUESTION_ERROR:                   'ask_question_error',

  // ── Questionnaire ─────────────────────────────────────────────────────────
  QUESTIONNAIRE_UPLOADED:               'questionnaire_uploaded',
  QUESTIONNAIRE_PROCESSING_STARTED:     'questionnaire_processing_started',
  QUESTIONNAIRE_PROCESSING_COMPLETED:   'questionnaire_processing_completed',
  QUESTIONNAIRE_TEMPLATE_DOWNLOADED:    'questionnaire_template_downloaded',
  QUESTIONNAIRE_LIBRARY_USED:           'questionnaire_library_used',
  QUESTIONNAIRE_UPLOAD_ERROR:           'questionnaire_upload_error',
  QUESTIONNAIRE_PROCESSING_ERROR:       'questionnaire_processing_error',

  // ── Frameworks / Gap Analysis ─────────────────────────────────────────────
  GAP_ANALYSIS_FRAMEWORK_SELECTED:      'gap_analysis_framework_selected',
  GAP_ANALYSIS_TAB_SWITCHED:            'gap_analysis_tab_switched',
  GAP_ANALYSIS_RUN_STARTED:             'gap_analysis_run_started',
  GAP_ANALYSIS_RUN_COMPLETED:           'gap_analysis_run_completed',
  GAP_ANALYSIS_CLAUSE_CLICKED:          'gap_analysis_clause_clicked',
  GAP_ANALYSIS_EXPORTED:                'gap_analysis_exported',
  GAP_ANALYSIS_FILTERED:                'gap_analysis_filtered',
  GAP_ANALYSIS_ERROR:                   'gap_analysis_error',

  // ── Agents ────────────────────────────────────────────────────────────────
  AGENT_WORKSPACE_OPENED:               'agent_workspace_opened',
  AGENT_TASK_STARTED:                   'agent_task_started',
  AGENT_TASK_COMPLETED:                 'agent_task_completed',
  AGENT_TASK_INTERRUPTED:               'agent_task_interrupted',
  AGENT_MESSAGE_SENT:                   'agent_message_sent',
  AGENT_DOCUMENT_ATTACHED:              'agent_document_attached',
  AGENT_TASK_ERROR:                     'agent_task_error',

  // ── Integrations ──────────────────────────────────────────────────────────
  INTEGRATION_CONNECT_CLICKED:          'integration_connect_clicked',
  INTEGRATION_CONNECTED:                'integration_connected',
  INTEGRATION_ERROR:                    'integration_error',

  // ── Organization ──────────────────────────────────────────────────────────
  ORGANIZATION_SWITCHED:                'organization_switched',

} as const;

export type PostHogEventName = typeof POSTHOG_EVENTS[keyof typeof POSTHOG_EVENTS];


// ─────────────────────────────────────────────────────────────────────────────
// 2. SHARED PRIMITIVE TYPES
// ─────────────────────────────────────────────────────────────────────────────

export type AuthMethod            = 'google' | 'email' | 'microsoft';
export type ArtifactStep          = 'upload' | 'processing' | 'mapping';
export type ArtifactFilterType    = 'category' | 'doc_type' | 'ai_confidence' | 'status';
export type ConsistencyFactStatus = 'consistent' | 'inconsistent' | 'single_source';
export type AskContextType        = 'file' | 'control';
export type AskQuestionStep       = 'submission' | 'response';
export type QuestionnaireStep     = 'upload' | 'processing' | 'answer_generation';
export type GapAnalysisFramework  = 'hipaa' | 'iso_27001' | 'pci_dss' | string;
export type GapAnalysisTab        = 'management_clauses' | 'annex_a_controls';
export type GapAnalysisFilterType = 'category' | 'outcome' | 'confidence';
export type GapAnalysisStep       = 'run' | 'load' | 'export';
export type GapAnalysisFormat     = 'csv' | 'xlsx' | 'pdf' | string;
export type AgentMode             = 'plan' | 'auto';
export type AgentStep             = 'drive_download' | 'task_execution' | 'output_write';
export type IntegrationName       = 'vanta' | string;
export type IntegrationStep       = 'connect' | 'sync';


// ─────────────────────────────────────────────────────────────────────────────
// 3. EVENT PROPERTY INTERFACES
// ─────────────────────────────────────────────────────────────────────────────

// ── Auth ─────────────────────────────────────────────────────────────────────

export interface UserIdentifyProps {
  userId:    string;
  email:     string;
  name?:     string;
  org_id?:   string;
  org_name?: string;
}

export interface UserLoginFailedProps {
  method:       AuthMethod;
  error_reason: string;
}

// ── Artifacts ────────────────────────────────────────────────────────────────

export interface ArtifactUploadedProps {
  file_type:          string;    // e.g. 'pdf', 'docx', 'xlsx'
  file_size_mb:       number;
  file_count:         number;
  upload_duration_ms?: number;   // ms from file-select to upload-complete
}

export interface ArtifactProcessedProps {
  file_type:               string;
  ai_confidence?:          string | number;   // e.g. 'high' | 0.95
  doc_type?:               string;
  category?:               string;
  mapped_controls_count?:  number;
  processing_duration_ms?: number;            // ms from upload-complete to processed
}

export interface ArtifactUploadErrorProps {
  file_type?:     string;
  file_size_mb?:  number;
  error_type:     string;
  error_message:  string;
  step:           ArtifactStep;
}

// ── Consistency Check ─────────────────────────────────────────────────────────

export interface ConsistencyCheckViewedProps {
  total_facts:         number;
  consistent_facts:    number;
  inconsistent_facts:  number;
  single_source_facts: number;
  load_duration_ms?:   number;   // ms from navigation to table render
}

export interface ConsistencyCheckFactClickedProps {
  fact_name:        string;
  status:           ConsistencyFactStatus;
  document_source?: string;
}

export interface ConsistencyCheckErrorProps {
  error_type:    string;
  error_message: string;
}

// ── Ask a Question ────────────────────────────────────────────────────────────

export interface AskQuestionSubmittedProps {
  context_files_count:    number;
  context_controls_count: number;
  is_new_chat:            boolean;
}

export interface AskQuestionAnsweredProps {
  response_duration_ms: number;   // ms from submit-click to answer rendered
}

export interface AskQuestionErrorProps {
  error_type:    string;
  error_message: string;
  step:          AskQuestionStep;
}

// ── Questionnaire ─────────────────────────────────────────────────────────────

export interface QuestionnaireUploadedProps {
  file_type:          string;   // 'csv' | 'xlsx'
  row_count?:         number;
  upload_duration_ms?: number;
}

export interface QuestionnaireProcessingCompletedProps {
  questions_count:      number;
  answers_generated:    number;
  processing_duration_ms: number;   // ms from processing_started to completed
}

export interface QuestionnaireProcessingErrorProps {
  error_type:    string;
  error_message: string;
  step:          QuestionnaireStep;
}

// ── Gap Analysis ──────────────────────────────────────────────────────────────

export interface GapAnalysisFrameworkSelectedProps {
  framework:         GapAnalysisFramework;
  load_duration_ms?: number;   // ms from click to clauses rendered
}

export interface GapAnalysisTabSwitchedProps {
  framework: GapAnalysisFramework;
  tab:       GapAnalysisTab;
}

export interface GapAnalysisRunStartedProps {
  framework:    GapAnalysisFramework;
  clauses_count: number;
}

export interface GapAnalysisRunCompletedProps {
  framework:        GapAnalysisFramework;
  clauses_count:    number;
  conformity:       number;
  major_nc:         number;
  minor_nc:         number;
  obs:              number;
  ofi:              number;
  run_duration_ms:  number;   // ms from run-started to results populated
}

export interface GapAnalysisClauseClickedProps {
  clause_id:   string;
  clause_name: string;
  category?:   string;
  framework:   GapAnalysisFramework;
}

export interface GapAnalysisExportedProps {
  format:             GapAnalysisFormat;
  framework:          GapAnalysisFramework;
  export_duration_ms?: number;
}

export interface GapAnalysisErrorProps {
  framework:     GapAnalysisFramework;
  error_type:    string;
  error_message: string;
  step:          GapAnalysisStep;
}

// ── Agents ────────────────────────────────────────────────────────────────────

export interface AgentWorkspaceOpenedProps {
  agent_name:               string;
  framework:                string;
  drive_download_duration_ms?: number;   // ms from workspace open to files loaded
}

export interface AgentTaskStartedProps {
  agent_name: string;
  framework:  string;
  mode:       AgentMode;
}

export interface AgentTaskCompletedProps {
  agent_name:       string;
  framework:        string;
  mode:             AgentMode;
  task_duration_ms: number;   // ms from task_started to task_completed
}

export interface AgentTaskInterruptedProps {
  agent_name:          string;
  framework:           string;
  mode:                AgentMode;
  interrupted_at_ms?:  number;   // ms elapsed when interrupted
}

export interface AgentMessageSentProps {
  agent_name: string;
  framework:  string;
}

export interface AgentDocumentAttachedProps {
  agent_name: string;
  framework:  string;
  file_type:  string;
}

export interface AgentTaskErrorProps {
  agent_name:    string;
  framework:     string;
  mode:          AgentMode;
  error_type:    string;
  error_message: string;
  step:          AgentStep;
}

// ── Integrations ──────────────────────────────────────────────────────────────

export interface IntegrationErrorProps {
  integration:   IntegrationName;
  error_type:    string;
  error_message: string;
  step:          IntegrationStep;
}


// ─────────────────────────────────────────────────────────────────────────────
// 4. MAIN ANALYTICS OBJECT
// ─────────────────────────────────────────────────────────────────────────────

export const analytics = {

  /**
   * ── IDENTIFY ──────────────────────────────────────────────────────────────
   * Call IMMEDIATELY after a successful login or signup.
   * Links all subsequent PostHog events to this user + org.
   *
   * @example
   *   analytics.identify({ userId: user.id, email: user.email, org_id: org.id, org_name: org.name });
   */
  identify(props: UserIdentifyProps): void {
    posthog.identify(props.userId, {
      email:    props.email,
      name:     props.name,
      org_id:   props.org_id,
      org_name: props.org_name,
    });
    if (props.org_id && props.org_name) {
      posthog.group('organization', props.org_id, { name: props.org_name });
    }
  },

  /**
   * ── RESET ─────────────────────────────────────────────────────────────────
   * Call on logout. Clears the PostHog identity so the next session is clean.
   *
   * @example
   *   analytics.reset();
   */
  reset(): void {
    posthog.reset();
  },


  // ── AUTH ──────────────────────────────────────────────────────────────────

  auth: {
    /**
     * Fire after a new account is created.
     * @param method  'google' | 'email' | 'microsoft'
     */
    signedUp(method: AuthMethod): void {
      posthog.capture(POSTHOG_EVENTS.USER_SIGNED_UP, { method });
    },

    /**
     * Fire after a successful login (before or together with identify()).
     * @param method  'google' | 'email' | 'microsoft'
     */
    loggedIn(method: AuthMethod): void {
      posthog.capture(POSTHOG_EVENTS.USER_LOGGED_IN, { method });
    },

    /**
     * Fire when a login attempt fails.
     * @param method        'google' | 'email' | 'microsoft'
     * @param error_reason  Human-readable reason string from the API/SDK
     */
    loginFailed(method: AuthMethod, error_reason: string): void {
      posthog.capture(POSTHOG_EVENTS.USER_LOGIN_FAILED, { method, error_reason });
    },
  },


  // ── ARTIFACTS ─────────────────────────────────────────────────────────────

  artifacts: {
    /** Fire when the /artifacts page mounts. */
    pageViewed(): void {
      posthog.capture(POSTHOG_EVENTS.ARTIFACT_PAGE_VIEWED);
    },

    /**
     * Fire when the upload API call succeeds (not on file-select).
     * Include upload_duration_ms = time from file-select to API success.
     */
    uploaded(props: ArtifactUploadedProps): void {
      posthog.capture(POSTHOG_EVENTS.ARTIFACT_UPLOADED, props);
    },

    /**
     * Fire when the artifact status changes to "Processed" in the UI.
     * Include processing_duration_ms = time from upload success to processed.
     */
    processed(props: ArtifactProcessedProps): void {
      posthog.capture(POSTHOG_EVENTS.ARTIFACT_PROCESSED, props);
    },

    /** Fire when user confirms deletion of an artifact. */
    deleted(file_type: string): void {
      posthog.capture(POSTHOG_EVENTS.ARTIFACT_DELETED, { file_type });
    },

    /** Fire when any filter dropdown value changes. */
    filtered(filter_type: ArtifactFilterType, value?: string): void {
      posthog.capture(POSTHOG_EVENTS.ARTIFACT_FILTERED, { filter_type, value });
    },

    /** Fire on search input (debounce to 500 ms before firing). */
    searched(): void {
      posthog.capture(POSTHOG_EVENTS.ARTIFACT_SEARCHED);
    },

    /** Fire whenever an error is caught in the artifact workflow. */
    uploadError(props: ArtifactUploadErrorProps): void {
      posthog.capture(POSTHOG_EVENTS.ARTIFACT_UPLOAD_ERROR, props);
    },
  },


  // ── CONSISTENCY CHECK ─────────────────────────────────────────────────────

  consistencyCheck: {
    /**
     * Fire when the consistency check page finishes loading its data.
     * Capture the fact counts directly from the API response.
     * Include load_duration_ms = time from navigation to table render.
     */
    viewed(props: ConsistencyCheckViewedProps): void {
      posthog.capture(POSTHOG_EVENTS.CONSISTENCY_CHECK_VIEWED, props);
    },

    /** Fire when a user expands/clicks on an individual fact row. */
    factClicked(props: ConsistencyCheckFactClickedProps): void {
      posthog.capture(POSTHOG_EVENTS.CONSISTENCY_CHECK_FACT_CLICKED, props);
    },

    /** Fire when the Status filter dropdown value changes. */
    filtered(filter_type: 'status', value?: string): void {
      posthog.capture(POSTHOG_EVENTS.CONSISTENCY_CHECK_FILTERED, { filter_type, value });
    },

    /** Fire on search input (debounce 500 ms). */
    searched(): void {
      posthog.capture(POSTHOG_EVENTS.CONSISTENCY_CHECK_SEARCHED);
    },

    /** Fire when the consistency check API call or render fails. */
    error(props: ConsistencyCheckErrorProps): void {
      posthog.capture(POSTHOG_EVENTS.CONSISTENCY_CHECK_ERROR, props);
    },
  },


  // ── ASK A QUESTION ────────────────────────────────────────────────────────

  askQuestion: {
    /**
     * Fire when the user clicks "Ask" / hits Enter to submit a question.
     * Capture context counts at submission time.
     */
    submitted(props: AskQuestionSubmittedProps): void {
      posthog.capture(POSTHOG_EVENTS.ASK_QUESTION_SUBMITTED, props);
    },

    /**
     * Fire when the AI answer finishes streaming/rendering in the chat.
     * response_duration_ms = time from submit-click to answer fully rendered.
     */
    answered(props: AskQuestionAnsweredProps): void {
      posthog.capture(POSTHOG_EVENTS.ASK_QUESTION_ANSWERED, props);
    },

    /** Fire when user clicks "+ New Chat". */
    chatCreated(): void {
      posthog.capture(POSTHOG_EVENTS.ASK_QUESTION_CHAT_CREATED);
    },

    /** Fire when user deletes a chat from the history panel. */
    chatDeleted(): void {
      posthog.capture(POSTHOG_EVENTS.ASK_QUESTION_CHAT_DELETED);
    },

    /**
     * Fire when user adds context via @ (file) or + (upload).
     * @param type  'file' = existing artifact, 'control' = control reference
     */
    contextAdded(type: AskContextType): void {
      posthog.capture(POSTHOG_EVENTS.ASK_QUESTION_CONTEXT_ADDED, { type });
    },

    /** Fire when an API error occurs during question submission or response. */
    error(props: AskQuestionErrorProps): void {
      posthog.capture(POSTHOG_EVENTS.ASK_QUESTION_ERROR, props);
    },
  },


  // ── QUESTIONNAIRE ─────────────────────────────────────────────────────────

  questionnaire: {
    /**
     * Fire when the questionnaire file upload API call succeeds.
     * Include upload_duration_ms = time from file-select to upload complete.
     */
    uploaded(props: QuestionnaireUploadedProps): void {
      posthog.capture(POSTHOG_EVENTS.QUESTIONNAIRE_UPLOADED, props);
    },

    /** Fire when the AI processing job begins (spinner appears). */
    processingStarted(): void {
      posthog.capture(POSTHOG_EVENTS.QUESTIONNAIRE_PROCESSING_STARTED);
    },

    /**
     * Fire when the AI answers are returned and rendered.
     * processing_duration_ms = time from processingStarted to answers visible.
     */
    processingCompleted(props: QuestionnaireProcessingCompletedProps): void {
      posthog.capture(POSTHOG_EVENTS.QUESTIONNAIRE_PROCESSING_COMPLETED, props);
    },

    /** Fire when user clicks "Download Template". */
    templateDownloaded(): void {
      posthog.capture(POSTHOG_EVENTS.QUESTIONNAIRE_TEMPLATE_DOWNLOADED);
    },

    /** Fire when user clicks "Use from Library". */
    libraryUsed(): void {
      posthog.capture(POSTHOG_EVENTS.QUESTIONNAIRE_LIBRARY_USED);
    },

    /** Fire when the upload API or file parse fails. */
    uploadError(error_type: string, error_message: string): void {
      posthog.capture(POSTHOG_EVENTS.QUESTIONNAIRE_UPLOAD_ERROR, { error_type, error_message });
    },

    /** Fire when the AI processing job fails. */
    processingError(props: QuestionnaireProcessingErrorProps): void {
      posthog.capture(POSTHOG_EVENTS.QUESTIONNAIRE_PROCESSING_ERROR, props);
    },
  },


  // ── GAP ANALYSIS / FRAMEWORKS ─────────────────────────────────────────────

  gapAnalysis: {
    /**
     * Fire when user clicks on a framework card (HIPAA, ISO 27001, PCI DSS…).
     * Include load_duration_ms = time from click to clauses rendered.
     */
    frameworkSelected(props: GapAnalysisFrameworkSelectedProps): void {
      posthog.capture(POSTHOG_EVENTS.GAP_ANALYSIS_FRAMEWORK_SELECTED, props);
    },

    /** Fire when user switches between Management Clauses / Annex A Controls tabs. */
    tabSwitched(props: GapAnalysisTabSwitchedProps): void {
      posthog.capture(POSTHOG_EVENTS.GAP_ANALYSIS_TAB_SWITCHED, props);
    },

    /** Fire when user clicks "Run Gap Analysis". */
    runStarted(props: GapAnalysisRunStartedProps): void {
      posthog.capture(POSTHOG_EVENTS.GAP_ANALYSIS_RUN_STARTED, props);
    },

    /**
     * Fire when results populate after a Gap Analysis run.
     * run_duration_ms = time from runStarted to results visible.
     * Capture all outcome counts from the API response.
     */
    runCompleted(props: GapAnalysisRunCompletedProps): void {
      posthog.capture(POSTHOG_EVENTS.GAP_ANALYSIS_RUN_COMPLETED, props);
    },

    /** Fire when user clicks on a clause row to expand it. */
    clauseClicked(props: GapAnalysisClauseClickedProps): void {
      posthog.capture(POSTHOG_EVENTS.GAP_ANALYSIS_CLAUSE_CLICKED, props);
    },

    /**
     * Fire when the export file starts downloading.
     * export_duration_ms = time from Export click to download triggered.
     */
    exported(props: GapAnalysisExportedProps): void {
      posthog.capture(POSTHOG_EVENTS.GAP_ANALYSIS_EXPORTED, props);
    },

    /** Fire when any filter dropdown value changes. */
    filtered(filter_type: GapAnalysisFilterType, value?: string): void {
      posthog.capture(POSTHOG_EVENTS.GAP_ANALYSIS_FILTERED, { filter_type, value });
    },

    /** Fire when the gap analysis API call or render fails. */
    error(props: GapAnalysisErrorProps): void {
      posthog.capture(POSTHOG_EVENTS.GAP_ANALYSIS_ERROR, props);
    },
  },


  // ── AGENTS ────────────────────────────────────────────────────────────────

  agents: {
    /**
     * Fire when the agent workspace tab opens and files finish loading.
     * drive_download_duration_ms = time from workspace open to "files loaded" state.
     */
    workspaceOpened(props: AgentWorkspaceOpenedProps): void {
      posthog.capture(POSTHOG_EVENTS.AGENT_WORKSPACE_OPENED, props);
    },

    /** Fire when user clicks "Start Task". */
    taskStarted(props: AgentTaskStartedProps): void {
      posthog.capture(POSTHOG_EVENTS.AGENT_TASK_STARTED, props);
    },

    /**
     * Fire when the agent signals task completion.
     * task_duration_ms = time from taskStarted to task_completed signal.
     */
    taskCompleted(props: AgentTaskCompletedProps): void {
      posthog.capture(POSTHOG_EVENTS.AGENT_TASK_COMPLETED, props);
    },

    /**
     * Fire when user clicks "Interrupt".
     * interrupted_at_ms = ms elapsed since taskStarted at the moment of interrupt.
     */
    taskInterrupted(props: AgentTaskInterruptedProps): void {
      posthog.capture(POSTHOG_EVENTS.AGENT_TASK_INTERRUPTED, props);
    },

    /** Fire when user sends a message in the agent chat. */
    messageSent(props: AgentMessageSentProps): void {
      posthog.capture(POSTHOG_EVENTS.AGENT_MESSAGE_SENT, props);
    },

    /** Fire when user attaches a document via the paperclip button. */
    documentAttached(props: AgentDocumentAttachedProps): void {
      posthog.capture(POSTHOG_EVENTS.AGENT_DOCUMENT_ATTACHED, props);
    },

    /** Fire when any error is caught in the agent workflow. */
    taskError(props: AgentTaskErrorProps): void {
      posthog.capture(POSTHOG_EVENTS.AGENT_TASK_ERROR, props);
    },
  },


  // ── INTEGRATIONS ──────────────────────────────────────────────────────────

  integrations: {
    /** Fire when user clicks "Connect with Vanta" (or any future integration). */
    connectClicked(integration: IntegrationName): void {
      posthog.capture(POSTHOG_EVENTS.INTEGRATION_CONNECT_CLICKED, { integration });
    },

    /** Fire when OAuth/API connection handshake succeeds. */
    connected(integration: IntegrationName): void {
      posthog.capture(POSTHOG_EVENTS.INTEGRATION_CONNECTED, { integration });
    },

    /** Fire when the connection or sync fails. */
    error(props: IntegrationErrorProps): void {
      posthog.capture(POSTHOG_EVENTS.INTEGRATION_ERROR, props);
    },
  },


  // ── ORGANIZATION ──────────────────────────────────────────────────────────

  organization: {
    /**
     * Fire when user selects a different organization from the top-right dropdown.
     * Also re-groups the PostHog session under the new org.
     */
    switched(org_name: string, org_id?: string): void {
      if (org_id) {
        posthog.group('organization', org_id, { name: org_name });
      }
      posthog.capture(POSTHOG_EVENTS.ORGANIZATION_SWITCHED, { org_name, org_id });
    },
  },

};
