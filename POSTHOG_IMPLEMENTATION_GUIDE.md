# Trenta — PostHog Frontend Instrumentation Guide

> **Purpose:** Step-by-step instructions for the frontend team to instrument all 36 custom PostHog events across every section of the Trenta platform.
> **Target file:** `src/shared/utils/analytics.ts` (drop-in file provided separately)
> **PostHog SDK:** Already integrated via `PostHogProvider` in `main.tsx` ✅

---

## Table of Contents

1. [Setup — One-time steps](#1-setup--one-time-steps)
2. [Timing Pattern](#2-timing-pattern-for-duration_ms-properties)
3. [Authentication](#3-authentication)
4. [Artifacts](#4-artifacts)
5. [Consistency Check](#5-consistency-check)
6. [Ask a Question](#6-ask-a-question)
7. [Questionnaire](#7-questionnaire)
8. [Frameworks / Gap Analysis](#8-frameworks--gap-analysis)
9. [Agents](#9-agents)
10. [Integrations](#10-integrations)
11. [Organization Switcher](#11-organization-switcher)
12. [Error Handling Pattern](#12-error-handling-pattern)
13. [Quick Reference — All 36 Events](#13-quick-reference--all-36-events)
14. [Testing Checklist](#14-testing-checklist)

---

## 1. Setup — One-time steps

### 1.1 Drop in the analytics utility

Copy `analytics.ts` into your project at:

```
src/shared/utils/analytics.ts
```

No npm install required — it only imports from `posthog-js` which is already a dependency.

---

### 1.2 Add path alias (if not already present)

In `tsconfig.json` / `vite.config.ts`, ensure `@/shared/utils/analytics` resolves correctly. Your existing `@/` alias should already cover this.

---

### 1.3 Call `analytics.identify()` after every login

This is the **most critical step**. Without identify, all events are anonymous and cannot be tied to a user or organisation.

**Where:** In whichever Redux thunk / callback handles successful login/signup — immediately after the user object is available.

```ts
// Example: inside your loginSuccess thunk or onSuccess callback
import { analytics } from '@/shared/utils/analytics';

// After receiving user + org from the API:
analytics.identify({
  userId:   user.id,           // string — your internal user ID
  email:    user.email,
  name:     user.name,         // optional
  org_id:   org.id,            // optional but strongly recommended
  org_name: org.name,          // optional but strongly recommended
});
```

---

### 1.4 Call `analytics.reset()` on logout

```ts
// In your logout thunk / handler:
import { analytics } from '@/shared/utils/analytics';

analytics.reset();
// then clear Redux state, redirect to /login, etc.
```

---

## 2. Timing Pattern (for `duration_ms` properties)

Several events require a `duration_ms` property to power the Workflow Performance dashboard. Use `performance.now()`:

```ts
// Start the timer BEFORE the async operation
const t0 = performance.now();

// ... do the async work (API call, polling, etc.) ...

// When the operation completes, calculate duration
const duration_ms = Math.round(performance.now() - t0);
```

Store `t0` in a `useRef` if you need it across renders:

```ts
const uploadStartRef = useRef<number | null>(null);

// On file select:
uploadStartRef.current = performance.now();

// On upload success:
const upload_duration_ms = Math.round(performance.now() - uploadStartRef.current!);
```

---

## 3. Authentication

### Events
| Event | When to fire |
|---|---|
| `user_signed_up` | New account created successfully |
| `user_logged_in` | Existing user logs in successfully |
| `user_login_failed` | Login attempt fails |

---

### 3.1 Google SSO Login

**File:** The component/hook handling the Google OAuth `onSuccess` callback.

```tsx
import { analytics } from '@/shared/utils/analytics';

// On Google OAuth success:
const handleGoogleSuccess = async (credentialResponse) => {
  try {
    const result = await dispatch(loginWithGoogle(credentialResponse));

    analytics.identify({
      userId:   result.user.id,
      email:    result.user.email,
      name:     result.user.name,
      org_id:   result.org.id,
      org_name: result.org.name,
    });
    analytics.auth.loggedIn('google');

  } catch (err) {
    analytics.auth.loginFailed('google', err.message ?? 'unknown_error');
  }
};
```

---

### 3.2 Microsoft SSO Login

**File:** The component/hook handling MSAL `loginPopup` / `loginRedirect`.

```tsx
// On MSAL success:
analytics.identify({ userId, email, name, org_id, org_name });
analytics.auth.loggedIn('microsoft');

// On MSAL failure:
analytics.auth.loginFailed('microsoft', error.errorMessage ?? 'msal_error');
```

---

### 3.3 Email / Password Login

**File:** The login form submit handler.

```tsx
const handleEmailLogin = async (e) => {
  e.preventDefault();
  try {
    const result = await dispatch(loginWithEmail({ email, password }));

    analytics.identify({ userId: result.user.id, email: result.user.email, ... });
    analytics.auth.loggedIn('email');

  } catch (err) {
    analytics.auth.loginFailed('email', err.message ?? 'invalid_credentials');
  }
};
```

---

### 3.4 Sign Up

```tsx
// After successful account creation API call:
analytics.identify({ userId: newUser.id, email: newUser.email, ... });
analytics.auth.signedUp(method); // 'google' | 'email' | 'microsoft'
```

---

## 4. Artifacts

### Events
| Event | When to fire |
|---|---|
| `artifact_page_viewed` | `/artifacts` page mounts |
| `artifact_uploaded` | Upload API call succeeds |
| `artifact_processed` | Artifact status changes to "Processed" |
| `artifact_deleted` | User confirms artifact deletion |
| `artifact_filtered` | Any filter dropdown changes value |
| `artifact_searched` | Search input used (debounced 500 ms) |
| `artifact_upload_error` | Any error in the artifact workflow |

---

### 4.1 Page view

**File:** Artifacts page component (`ArtifactsPage.tsx` or similar)

```tsx
import { useEffect } from 'react';
import { analytics } from '@/shared/utils/analytics';

useEffect(() => {
  analytics.artifacts.pageViewed();
}, []);
```

---

### 4.2 Upload with timing

**File:** The upload handler / dropzone component.

```tsx
import { useRef } from 'react';
import { analytics } from '@/shared/utils/analytics';

const uploadStartRef = useRef<number | null>(null);

// When user selects / drops files:
const handleFileSelect = (files: File[]) => {
  uploadStartRef.current = performance.now();
};

// When upload API call succeeds:
const handleUploadSuccess = (files: File[]) => {
  const upload_duration_ms = uploadStartRef.current
    ? Math.round(performance.now() - uploadStartRef.current)
    : undefined;

  analytics.artifacts.uploaded({
    file_type:         files[0].name.split('.').pop() ?? 'unknown',
    file_size_mb:      parseFloat((files[0].size / 1_048_576).toFixed(2)),
    file_count:        files.length,
    upload_duration_ms,
  });
};

// When upload API call fails:
const handleUploadError = (err: Error, files: File[]) => {
  analytics.artifacts.uploadError({
    file_type:     files[0]?.name.split('.').pop() ?? 'unknown',
    file_size_mb:  parseFloat((files[0]?.size / 1_048_576).toFixed(2)),
    error_type:    'upload_failed',
    error_message: err.message,
    step:          'upload',
  });
};
```

---

### 4.3 Processed — polling or WebSocket update

When your app detects an artifact status change to "Processed" (via polling / WebSocket / re-fetch):

```tsx
// In the status-update handler:
const processingStartRef = useRef<Record<string, number>>({}); // keyed by artifact ID

// When upload completes, start the processing timer:
processingStartRef.current[artifactId] = performance.now();

// When status becomes "Processed":
const processing_duration_ms = processingStartRef.current[artifactId]
  ? Math.round(performance.now() - processingStartRef.current[artifactId])
  : undefined;

analytics.artifacts.processed({
  file_type:               artifact.file_type,
  ai_confidence:           artifact.ai_confidence,    // from API response
  doc_type:                artifact.doc_type,
  category:                artifact.category,
  mapped_controls_count:   artifact.mapped_controls?.length ?? 0,
  processing_duration_ms,
});
```

---

### 4.4 Delete

```tsx
// In the delete confirmation handler:
analytics.artifacts.deleted(artifact.file_type);
```

---

### 4.5 Filter dropdowns

```tsx
// On Category dropdown change:
analytics.artifacts.filtered('category', selectedValue);

// On Doc Type dropdown change:
analytics.artifacts.filtered('doc_type', selectedValue);

// On AI Confidence dropdown change:
analytics.artifacts.filtered('ai_confidence', selectedValue);

// On Status dropdown change:
analytics.artifacts.filtered('status', selectedValue);
```

---

### 4.6 Search (debounced)

```tsx
import { useMemo } from 'react';
import { debounce } from 'lodash'; // or your debounce util

const trackSearch = useMemo(
  () => debounce(() => analytics.artifacts.searched(), 500),
  []
);

// In the search input onChange:
<input onChange={(e) => { setQuery(e.target.value); trackSearch(); }} />
```

---

## 5. Consistency Check

### Events
| Event | When to fire |
|---|---|
| `consistency_check_viewed` | Page loads and data renders |
| `consistency_check_fact_clicked` | User expands a fact row |
| `consistency_check_filtered` | Status filter changes |
| `consistency_check_searched` | Search input used |
| `consistency_check_error` | API/render fails |

---

### 5.1 Page viewed + timing

```tsx
const pageLoadStartRef = useRef<number>(performance.now());

// When data finishes loading and table renders:
useEffect(() => {
  if (factsData && !isLoading) {
    analytics.consistencyCheck.viewed({
      total_facts:         factsData.total_objective_facts,
      consistent_facts:    factsData.consistent_facts,
      inconsistent_facts:  factsData.inconsistent_facts,
      single_source_facts: factsData.single_source,
      load_duration_ms:    Math.round(performance.now() - pageLoadStartRef.current),
    });
  }
}, [factsData, isLoading]);
```

---

### 5.2 Fact row clicked

```tsx
const handleFactClick = (fact) => {
  analytics.consistencyCheck.factClicked({
    fact_name:        fact.name,
    status:           fact.status,   // 'consistent' | 'inconsistent' | 'single_source'
    document_source:  fact.document_source,
  });
};
```

---

### 5.3 Filter

```tsx
analytics.consistencyCheck.filtered('status', selectedStatus);
```

---

### 5.4 Search (debounced)

```tsx
const trackSearch = useMemo(
  () => debounce(() => analytics.consistencyCheck.searched(), 500),
  []
);
```

---

### 5.5 Error

```tsx
// In your error boundary or catch block:
analytics.consistencyCheck.error({
  error_type:    'api_failure',
  error_message: err.message,
});
```

---

## 6. Ask a Question

### Events
| Event | When to fire |
|---|---|
| `ask_question_submitted` | User clicks Ask / hits Enter |
| `ask_question_answered` | AI answer fully rendered |
| `ask_question_chat_created` | User clicks "+ New Chat" |
| `ask_question_chat_deleted` | User deletes a chat |
| `ask_question_context_added` | User adds file/control via @ or + |
| `ask_question_error` | Submission or response fails |

---

### 6.1 Question submitted + answer timing

```tsx
const submitStartRef = useRef<number | null>(null);

const handleSubmit = async () => {
  submitStartRef.current = performance.now();

  analytics.askQuestion.submitted({
    context_files_count:    attachedFiles.length,
    context_controls_count: attachedControls.length,
    is_new_chat:            !currentChatId,
  });

  try {
    await sendQuestion(question);
    // Fire answered when the stream/response is fully complete:
    analytics.askQuestion.answered({
      response_duration_ms: Math.round(performance.now() - submitStartRef.current!),
    });
  } catch (err) {
    analytics.askQuestion.error({
      error_type:    'api_error',
      error_message: err.message,
      step:          'response',
    });
  }
};
```

---

### 6.2 New chat created

```tsx
// In "+ New Chat" button handler:
analytics.askQuestion.chatCreated();
```

---

### 6.3 Chat deleted

```tsx
// In the delete chat handler (from the history panel ⋮ menu):
analytics.askQuestion.chatDeleted();
```

---

### 6.4 Context added

```tsx
// When user uses @ to add an existing artifact:
analytics.askQuestion.contextAdded('file');

// When user uses + to upload a new file into the chat:
analytics.askQuestion.contextAdded('file');

// When user adds a control reference:
analytics.askQuestion.contextAdded('control');
```

---

## 7. Questionnaire

### Events
| Event | When to fire |
|---|---|
| `questionnaire_uploaded` | File upload API succeeds |
| `questionnaire_processing_started` | Processing job begins |
| `questionnaire_processing_completed` | AI answers are returned |
| `questionnaire_template_downloaded` | "Download Template" clicked |
| `questionnaire_library_used` | "Use from Library" clicked |
| `questionnaire_upload_error` | File upload or parse fails |
| `questionnaire_processing_error` | AI processing job fails |

---

### 7.1 Upload

```tsx
const uploadStartRef = useRef<number | null>(null);

// On file select:
uploadStartRef.current = performance.now();

// On upload success:
analytics.questionnaire.uploaded({
  file_type:          file.name.split('.').pop() ?? 'unknown',  // 'csv' or 'xlsx'
  row_count:          parsedRowCount,   // if available from parse response
  upload_duration_ms: Math.round(performance.now() - uploadStartRef.current!),
});

// On upload failure:
analytics.questionnaire.uploadError('file_parse_error', err.message);
```

---

### 7.2 Processing with timing

```tsx
const processingStartRef = useRef<number | null>(null);

// When processing begins (spinner/progress appears):
processingStartRef.current = performance.now();
analytics.questionnaire.processingStarted();

// When AI returns answers:
analytics.questionnaire.processingCompleted({
  questions_count:       result.total_questions,
  answers_generated:     result.answers_generated,
  processing_duration_ms: Math.round(performance.now() - processingStartRef.current!),
});

// If processing fails:
analytics.questionnaire.processingError({
  error_type:    'ai_processing_failed',
  error_message: err.message,
  step:          'answer_generation',
});
```

---

### 7.3 Template + Library

```tsx
// "Download Template" button:
<button onClick={() => {
  analytics.questionnaire.templateDownloaded();
  downloadTemplate();
}}>
  Download Template
</button>

// "Use from Library" button:
<button onClick={() => {
  analytics.questionnaire.libraryUsed();
  openLibrary();
}}>
  Use from Library
</button>
```

---

## 8. Frameworks / Gap Analysis

### Events
| Event | When to fire |
|---|---|
| `gap_analysis_framework_selected` | User clicks a framework card |
| `gap_analysis_tab_switched` | Tab changes (Management / Annex A) |
| `gap_analysis_run_started` | "Run Gap Analysis" clicked |
| `gap_analysis_run_completed` | Results populate |
| `gap_analysis_clause_clicked` | Clause row expanded/clicked |
| `gap_analysis_exported` | Export file downloads |
| `gap_analysis_filtered` | Any filter changes |
| `gap_analysis_error` | API/run/export fails |

---

### 8.1 Framework selected + load timing

```tsx
const frameworkLoadStartRef = useRef<number | null>(null);

const handleFrameworkClick = (framework: string) => {
  frameworkLoadStartRef.current = performance.now();
  setSelectedFramework(framework);
};

// When clauses render:
useEffect(() => {
  if (clauses && selectedFramework && frameworkLoadStartRef.current) {
    analytics.gapAnalysis.frameworkSelected({
      framework:        selectedFramework,
      load_duration_ms: Math.round(performance.now() - frameworkLoadStartRef.current),
    });
    frameworkLoadStartRef.current = null;
  }
}, [clauses]);
```

---

### 8.2 Tab switch

```tsx
const handleTabSwitch = (tab: 'management_clauses' | 'annex_a_controls') => {
  analytics.gapAnalysis.tabSwitched({ framework: selectedFramework, tab });
  setActiveTab(tab);
};
```

---

### 8.3 Run Gap Analysis + timing

```tsx
const runStartRef = useRef<number | null>(null);

const handleRunGapAnalysis = async () => {
  runStartRef.current = performance.now();

  analytics.gapAnalysis.runStarted({
    framework:     selectedFramework,
    clauses_count: clauses.length,
  });

  try {
    const result = await runGapAnalysis(selectedFramework);

    analytics.gapAnalysis.runCompleted({
      framework:       selectedFramework,
      clauses_count:   clauses.length,
      conformity:      result.conformity,
      major_nc:        result.major_nc,
      minor_nc:        result.minor_nc,
      obs:             result.obs,
      ofi:             result.ofi,
      run_duration_ms: Math.round(performance.now() - runStartRef.current!),
    });
  } catch (err) {
    analytics.gapAnalysis.error({
      framework:     selectedFramework,
      error_type:    'run_failed',
      error_message: err.message,
      step:          'run',
    });
  }
};
```

---

### 8.4 Clause clicked

```tsx
const handleClauseClick = (clause) => {
  analytics.gapAnalysis.clauseClicked({
    clause_id:   clause.id,
    clause_name: clause.name,
    category:    clause.category,
    framework:   selectedFramework,
  });
};
```

---

### 8.5 Export

```tsx
const exportStartRef = useRef<number | null>(null);

const handleExport = async (format: string) => {
  exportStartRef.current = performance.now();
  try {
    await exportGapAnalysis(format);
    analytics.gapAnalysis.exported({
      format,
      framework:          selectedFramework,
      export_duration_ms: Math.round(performance.now() - exportStartRef.current!),
    });
  } catch (err) {
    analytics.gapAnalysis.error({
      framework:     selectedFramework,
      error_type:    'export_failed',
      error_message: err.message,
      step:          'export',
    });
  }
};
```

---

### 8.6 Filters

```tsx
analytics.gapAnalysis.filtered('category', selectedCategory);
analytics.gapAnalysis.filtered('outcome', selectedOutcome);
analytics.gapAnalysis.filtered('confidence', selectedConfidence);
```

---

## 9. Agents

### Events
| Event | When to fire |
|---|---|
| `agent_workspace_opened` | Workspace tab opens + files loaded |
| `agent_task_started` | "Start Task" clicked |
| `agent_task_completed` | Agent signals completion |
| `agent_task_interrupted` | "Interrupt" clicked |
| `agent_message_sent` | User sends a chat message |
| `agent_document_attached` | Paperclip file attach |
| `agent_task_error` | Any error in agent workflow |

---

### 9.1 Workspace opened + Drive download timing

```tsx
const driveLoadStartRef = useRef<number>(performance.now());

// When "Downloading from Google Drive..." spinner disappears and files are listed:
useEffect(() => {
  if (filesLoaded) {
    analytics.agents.workspaceOpened({
      agent_name:                  agentConfig.name,
      framework:                   agentConfig.framework,
      drive_download_duration_ms:  Math.round(performance.now() - driveLoadStartRef.current),
    });
  }
}, [filesLoaded]);
```

---

### 9.2 Task started + completed + interrupted

```tsx
const taskStartRef = useRef<number | null>(null);

const handleStartTask = () => {
  taskStartRef.current = performance.now();
  analytics.agents.taskStarted({
    agent_name: agentConfig.name,
    framework:  agentConfig.framework,
    mode:       selectedMode,   // 'plan' | 'auto'
  });
  startTask();
};

// When agent signals task is done:
const handleTaskComplete = () => {
  analytics.agents.taskCompleted({
    agent_name:       agentConfig.name,
    framework:        agentConfig.framework,
    mode:             selectedMode,
    task_duration_ms: Math.round(performance.now() - taskStartRef.current!),
  });
};

// When "Interrupt" is clicked:
const handleInterrupt = () => {
  analytics.agents.taskInterrupted({
    agent_name:         agentConfig.name,
    framework:          agentConfig.framework,
    mode:               selectedMode,
    interrupted_at_ms:  taskStartRef.current
      ? Math.round(performance.now() - taskStartRef.current)
      : undefined,
  });
  interruptTask();
};
```

---

### 9.3 Message sent

```tsx
// In the agent chat submit handler:
const handleAgentMessageSend = () => {
  analytics.agents.messageSent({
    agent_name: agentConfig.name,
    framework:  agentConfig.framework,
  });
  sendMessage(messageText);
};
```

---

### 9.4 Document attached

```tsx
// When user attaches a file via paperclip:
const handleAttach = (file: File) => {
  analytics.agents.documentAttached({
    agent_name: agentConfig.name,
    framework:  agentConfig.framework,
    file_type:  file.name.split('.').pop() ?? 'unknown',
  });
};
```

---

### 9.5 Task error

```tsx
// Wrap task execution in try/catch:
try {
  await executeTask();
} catch (err) {
  analytics.agents.taskError({
    agent_name:    agentConfig.name,
    framework:     agentConfig.framework,
    mode:          selectedMode,
    error_type:    'task_execution_failed',
    error_message: err.message,
    step:          'task_execution',
  });
}
```

---

## 10. Integrations

### Events
| Event | When to fire |
|---|---|
| `integration_connect_clicked` | "Connect with Vanta" button clicked |
| `integration_connected` | OAuth/API handshake succeeds |
| `integration_error` | Connection or sync fails |

---

```tsx
// "Connect with Vanta" button:
<button onClick={() => {
  analytics.integrations.connectClicked('vanta');
  initiateVantaOAuth();
}}>
  Connect with Vanta
</button>

// In the OAuth success callback:
analytics.integrations.connected('vanta');

// In the OAuth or sync error handler:
analytics.integrations.error({
  integration:   'vanta',
  error_type:    'oauth_failed',
  error_message: err.message,
  step:          'connect',
});
```

---

## 11. Organization Switcher

### Events
| Event | When to fire |
|---|---|
| `organization_switched` | User selects a different org from the top-right dropdown |

---

```tsx
// In the org dropdown onChange handler:
const handleOrgSwitch = (selectedOrg: Org) => {
  analytics.organization.switched(selectedOrg.name, selectedOrg.id);
  dispatch(switchOrganization(selectedOrg));
};
```

---

## 12. Error Handling Pattern

For all `*_error` events, use this consistent pattern in your try/catch blocks:

```tsx
// ✅ Pattern A — Component-level (React)
const handleOperation = async () => {
  try {
    await someApiCall();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    analytics.someFeature.error({
      error_type:    'api_failure',    // use a stable, searchable string
      error_message: message,
      step:          'the_step_name',
    });
  }
};

// ✅ Pattern B — Existing setupErrorTracking() in main.tsx
// The existing error tracking already captures uncaught JS exceptions.
// The analytics.*_error events complement this by adding workflow context.
// You do NOT need to remove setupErrorTracking() — run both in parallel.
```

**`error_type` naming convention — use these stable slugs:**

| Scenario | `error_type` value |
|---|---|
| Upload API failure | `upload_api_failed` |
| File too large / wrong type | `file_validation_error` |
| AI / LLM processing failure | `ai_processing_failed` |
| Network timeout | `network_timeout` |
| OAuth failure | `oauth_failed` |
| Google Drive access denied | `drive_access_denied` |
| Generic API 4xx | `api_client_error` |
| Generic API 5xx | `api_server_error` |

---

## 13. Quick Reference — All 36 Events

| # | Event Name | analytics.* call |
|---|---|---|
| 1 | `user_signed_up` | `analytics.auth.signedUp(method)` |
| 2 | `user_logged_in` | `analytics.auth.loggedIn(method)` |
| 3 | `user_login_failed` | `analytics.auth.loginFailed(method, reason)` |
| 4 | `artifact_page_viewed` | `analytics.artifacts.pageViewed()` |
| 5 | `artifact_uploaded` | `analytics.artifacts.uploaded({...})` |
| 6 | `artifact_processed` | `analytics.artifacts.processed({...})` |
| 7 | `artifact_deleted` | `analytics.artifacts.deleted(file_type)` |
| 8 | `artifact_filtered` | `analytics.artifacts.filtered(type, value)` |
| 9 | `artifact_searched` | `analytics.artifacts.searched()` |
| 10 | `artifact_upload_error` | `analytics.artifacts.uploadError({...})` |
| 11 | `consistency_check_viewed` | `analytics.consistencyCheck.viewed({...})` |
| 12 | `consistency_check_fact_clicked` | `analytics.consistencyCheck.factClicked({...})` |
| 13 | `consistency_check_filtered` | `analytics.consistencyCheck.filtered(type, value)` |
| 14 | `consistency_check_searched` | `analytics.consistencyCheck.searched()` |
| 15 | `consistency_check_error` | `analytics.consistencyCheck.error({...})` |
| 16 | `ask_question_submitted` | `analytics.askQuestion.submitted({...})` |
| 17 | `ask_question_answered` | `analytics.askQuestion.answered({...})` |
| 18 | `ask_question_chat_created` | `analytics.askQuestion.chatCreated()` |
| 19 | `ask_question_chat_deleted` | `analytics.askQuestion.chatDeleted()` |
| 20 | `ask_question_context_added` | `analytics.askQuestion.contextAdded(type)` |
| 21 | `ask_question_error` | `analytics.askQuestion.error({...})` |
| 22 | `questionnaire_uploaded` | `analytics.questionnaire.uploaded({...})` |
| 23 | `questionnaire_processing_started` | `analytics.questionnaire.processingStarted()` |
| 24 | `questionnaire_processing_completed` | `analytics.questionnaire.processingCompleted({...})` |
| 25 | `questionnaire_template_downloaded` | `analytics.questionnaire.templateDownloaded()` |
| 26 | `questionnaire_library_used` | `analytics.questionnaire.libraryUsed()` |
| 27 | `questionnaire_upload_error` | `analytics.questionnaire.uploadError(type, msg)` |
| 28 | `questionnaire_processing_error` | `analytics.questionnaire.processingError({...})` |
| 29 | `gap_analysis_framework_selected` | `analytics.gapAnalysis.frameworkSelected({...})` |
| 30 | `gap_analysis_tab_switched` | `analytics.gapAnalysis.tabSwitched({...})` |
| 31 | `gap_analysis_run_started` | `analytics.gapAnalysis.runStarted({...})` |
| 32 | `gap_analysis_run_completed` | `analytics.gapAnalysis.runCompleted({...})` |
| 33 | `gap_analysis_clause_clicked` | `analytics.gapAnalysis.clauseClicked({...})` |
| 34 | `gap_analysis_exported` | `analytics.gapAnalysis.exported({...})` |
| 35 | `gap_analysis_filtered` | `analytics.gapAnalysis.filtered(type, value)` |
| 36 | `gap_analysis_error` | `analytics.gapAnalysis.error({...})` |
| 37 | `agent_workspace_opened` | `analytics.agents.workspaceOpened({...})` |
| 38 | `agent_task_started` | `analytics.agents.taskStarted({...})` |
| 39 | `agent_task_completed` | `analytics.agents.taskCompleted({...})` |
| 40 | `agent_task_interrupted` | `analytics.agents.taskInterrupted({...})` |
| 41 | `agent_message_sent` | `analytics.agents.messageSent({...})` |
| 42 | `agent_document_attached` | `analytics.agents.documentAttached({...})` |
| 43 | `agent_task_error` | `analytics.agents.taskError({...})` |
| 44 | `integration_connect_clicked` | `analytics.integrations.connectClicked(name)` |
| 45 | `integration_connected` | `analytics.integrations.connected(name)` |
| 46 | `integration_error` | `analytics.integrations.error({...})` |
| 47 | `organization_switched` | `analytics.organization.switched(name, id)` |

---

## 14. Testing Checklist

After implementation, verify each section in the **PostHog Live Events** view (`app.posthog.com → Activity → Live events`):

### Auth
- [ ] `user_logged_in` fires with correct `method` after Google SSO login
- [ ] `user_logged_in` fires with `method: 'email'` after email login
- [ ] `user_login_failed` fires with `error_reason` after a failed login attempt
- [ ] `$identify` is called — user email and org appear in PostHog person properties

### Artifacts
- [ ] `artifact_page_viewed` fires on page mount
- [ ] `artifact_uploaded` fires with `file_type`, `file_size_mb`, `upload_duration_ms`
- [ ] `artifact_processed` fires with `ai_confidence`, `mapped_controls_count`, `processing_duration_ms`
- [ ] `artifact_filtered` fires with correct `filter_type` and `value`
- [ ] `artifact_searched` fires (debounced, not on every keystroke)

### Consistency Check
- [ ] `consistency_check_viewed` fires with correct fact counts
- [ ] `consistency_check_fact_clicked` fires with `status` on row click
- [ ] `load_duration_ms` is present and > 0

### Ask a Question
- [ ] `ask_question_submitted` fires with `context_files_count`
- [ ] `ask_question_answered` fires with `response_duration_ms` > 0
- [ ] `ask_question_chat_created` fires on "+ New Chat"
- [ ] `ask_question_context_added` fires with correct `type`

### Questionnaire
- [ ] `questionnaire_uploaded` fires with `row_count`
- [ ] `questionnaire_processing_started` fires before spinner
- [ ] `questionnaire_processing_completed` fires with `answers_generated` and `processing_duration_ms`
- [ ] `questionnaire_template_downloaded` fires on template button click

### Gap Analysis
- [ ] `gap_analysis_framework_selected` fires with `framework` and `load_duration_ms`
- [ ] `gap_analysis_run_started` fires on button click
- [ ] `gap_analysis_run_completed` fires with all outcome counts and `run_duration_ms`
- [ ] `gap_analysis_exported` fires with `format`

### Agents
- [ ] `agent_workspace_opened` fires with `drive_download_duration_ms`
- [ ] `agent_task_started` fires with `mode`
- [ ] `agent_task_completed` fires with `task_duration_ms`
- [ ] `agent_task_interrupted` fires with `interrupted_at_ms`

### Integrations
- [ ] `integration_connect_clicked` fires on "Connect with Vanta" click

### Organisation
- [ ] `organization_switched` fires when org is changed from dropdown

### Error Events
- [ ] Simulate a network failure — confirm `*_error` event fires with `error_type` and `error_message`
- [ ] `analytics.reset()` is called on logout — confirm PostHog person is reset

---

*File generated for Trenta frontend instrumentation — Part 1 of the PostHog Dashboard Plan.*
