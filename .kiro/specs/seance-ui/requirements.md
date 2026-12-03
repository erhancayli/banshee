# Requirements Document

## Introduction

The Seance UI is the user interface of BANSHEE. It lets a technician choose a machine or a bundled sample, listen to the machine for 10 seconds (or load an audio file), and read a verdict. The main flow has three steps: **1 · choose, 2 · listen, 3 · verdict**. Grimoire and Ghost Lab live one level down in a menu.

The interface follows the "Scare me, then make it easy" design language from product.md: a guiding banshee spirit, mischievous error microcopy that is always followed by the fix, and a dark Celtic-gothic look that stays professional and mobile-first (390 px first).

This feature adds the application shell, screens, audio capture, WAV parsing, the analysis Web Worker wrapper, `src/detectors/diagnose.ts`, persistence, and tests. It consumes the existing DSP core (`src/dsp`), detectors (`src/detectors`) and ghost simulator (`src/ghosts`) through their public interfaces.

**Hard constraint:** this feature SHALL NOT change any file in `src/dsp/`, `src/ghosts/` or `tests/golden/`.

## Glossary

- **Seance_App**: The BANSHEE single-page web application (Vite + React + TypeScript).
- **Seance_Screen**: The home screen, containing the spirit line, step strip, primary button, saved machines and sample list.
- **Machine_Card_Screen**: The screen where a user creates or edits a MachineProfile.
- **Listen_Screen**: The screen that records or loads audio and shows the live spectrogram.
- **Diagnosis_Screen**: The screen titled "The Banshee speaks" that shows the verdict.
- **Menu**: The navigation level below the main flow that links to Grimoire_Screen and Ghost_Lab_Screen.
- **Grimoire_Screen**: The screen that renders grimoire pages.
- **Ghost_Lab_Screen**: The screen that synthesizes, plays and diagnoses simulated faults.
- **Spirit**: The guiding banshee SVG (a wisp with two eyes and a flowing tail) that shows one short line per step.
- **Spirit_Line**: The single short sentence the Spirit shows on the current screen.
- **Step_Strip**: The "1 · choose / 2 · listen / 3 · verdict" indicator.
- **Sample**: An entry of `public/samples/samples.json` with `isBaseline` equal to false.
- **Baseline_Sample**: An entry of `public/samples/samples.json` with `isBaseline` equal to true. It is never listed as a selectable Sample.
- **Recorder**: The module that captures microphone audio using an AudioContext and an AudioWorklet.
- **Recorder_Worklet**: The AudioWorklet script served as the plain file `public/recorder-worklet.js`.
- **Wav_Parser**: The module that parses 16-bit PCM WAV bytes into a mono Float32Array and the true sample rate.
- **Audio_Loader**: The module that turns a File or a Sample into `{ samples, fs }`, using Wav_Parser first and `decodeAudioData` as fallback.
- **Analysis_Worker**: The module Web Worker `src/workers/analyze.worker.ts` that runs all DSP.
- **Analysis_Client**: The main-thread wrapper that creates the Analysis_Worker and exchanges messages with it.
- **Thinned_Spectrum**: A spectrum reduced for transfer: every bin up to 1 kHz, and above 1 kHz the maximum of each group of bins.
- **Diagnose_Function**: The function `diagnose()` in `src/detectors/diagnose.ts`.
- **Diagnosis**: The result of Diagnose_Function: ranked findings, health state, and notes.
- **Health_State**: One of *Silent*, *Whispering*, *Wailing*.
- **Finding_Card**: The UI element that shows one Finding.
- **Evidence_Chart**: An SVG chart of a spectrum with marked peaks.
- **Engineer_Mode**: A toggle that replaces the spooky narrative with exact numbers.
- **Spectrogram**: The canvas visual that shows live audio as rising spectral mist.
- **Storage**: The module that wraps every localStorage call in try/catch.
- **Baseline_Features**: The `Features` object saved as a machine's healthy fingerprint.
- **Quality_Problem**: One of: recording too quiet (RMS below −60 dBFS), clipped (more than 0.1 % of samples with |x| ≥ 0.999), too short (shorter than 8 s).
- **Palette**: night `#0b1016`, panels `#18232f`, bone text `#ece6d8`, spirit mint `#6fe3c8`, amber `#e8b85c`, red `#ff5a5f`.

## Requirements

### Requirement 1: Three-step main flow and home screen

**User Story:** As a maintenance technician, I want an obvious home screen with three steps, so that I know what to tap next without reading instructions.

#### Acceptance Criteria

1. WHEN the Seance_App starts, THE Seance_Screen SHALL display the Spirit_Line "Machines wail long before they die. Hold me against one and I'll tell you what I hear."
2. THE Seance_Screen SHALL display the Step_Strip with the labels "1 · choose", "2 · listen" and "3 · verdict".
3. THE Seance_Screen SHALL display exactly one primary button, labelled "Listen to a machine".
4. WHERE at least one machine is saved in Storage, THE Seance_Screen SHALL list the saved machines by name, each as a selectable item that opens the Listen_Screen for that machine.
5. WHEN the user activates the primary button, THE Seance_App SHALL open the Machine_Card_Screen.
6. THE Seance_Screen SHALL display the text "Private by design: the audio never leaves your phone."
7. THE Seance_Screen SHALL display a section titled "No machine nearby? Try a sample" that lists every Sample from `samples.json` and omits every Baseline_Sample.
8. THE Seance_Screen SHALL tag each listed Sample with the text "Real recording" when its `simulated` field is false and with the text "Simulated" when its `simulated` field is true.
9. WHEN the user selects a Sample, THE Seance_App SHALL load the Sample audio, run the full analysis, and open the Diagnosis_Screen without further input.
10. THE Seance_App SHALL provide access to the Menu from every screen.
11. IF `samples.json` cannot be loaded, THEN THE Seance_Screen SHALL hide the sample list and display a message that the samples are unavailable, while keeping the primary button usable.

### Requirement 2: Machine card

**User Story:** As a technician, I want to describe my machine once and have the app remember it, so that I do not re-enter details at every visit.

#### Acceptance Criteria

1. THE Machine_Card_Screen SHALL provide inputs for name, type (motor, pump, fan, gearbox, other), nameplate speed in rpm, and grid frequency (50 Hz or 60 Hz).
2. THE Machine_Card_Screen SHALL provide a bearing selector with the options "I don't know", "6205 (CWRU test-rig geometry)" and "Custom geometry…". No other presets are offered until their geometry has been checked against a source.
3. WHEN the user selects "Custom geometry…", THE Machine_Card_Screen SHALL display numeric inputs for the ball count n, ball diameter d in mm, pitch diameter D in mm, and contact angle in degrees.
4. WHEN the user selects "I don't know", THE Machine_Card_Screen SHALL store a MachineProfile without the `bearing` field.
5. IF the nameplate speed is not a number between 60 and 20 000 rpm, THEN THE Machine_Card_Screen SHALL display an inline message that states the allowed range and SHALL keep the save action disabled.
6. IF the name is empty, THEN THE Machine_Card_Screen SHALL display an inline message asking for a name and SHALL keep the save action disabled.
7. IF a Custom bearing has n below 3 or any of d, D below or equal to 0, or d greater than or equal to D, THEN THE Machine_Card_Screen SHALL display an inline message that names the invalid field and SHALL keep the save action disabled.
8. WHEN the user saves a valid machine card, THE Storage SHALL persist the MachineProfile in localStorage and THE Seance_App SHALL open the Listen_Screen for that machine.
9. FOR ALL valid MachineProfile objects, saving to Storage and then loading from Storage SHALL return an object equal to the original (round-trip property).
10. WHEN the user opens a saved machine, THE Machine_Card_Screen SHALL offer actions to edit and to delete that machine.
11. WHEN the user confirms deletion of a machine, THE Storage SHALL remove the MachineProfile and its Baseline_Features.

### Requirement 3: Persistence safety

**User Story:** As a user in private browsing mode, I want the app to keep working when storage is blocked, so that I can still run a diagnosis.

#### Acceptance Criteria

1. THE Storage SHALL wrap every localStorage read, write and removal in try/catch.
2. IF a localStorage operation throws, THEN THE Storage SHALL return an empty or default value for reads and SHALL report failure for writes without throwing.
3. IF a write to localStorage fails, THEN THE Seance_App SHALL display a message that saving is unavailable in this browser mode, and SHALL keep the current session usable.
4. IF stored JSON cannot be parsed, THEN THE Storage SHALL ignore the stored value and return the default value.
5. THE Storage SHALL store for a baseline only the `Features` object and SHALL store no raw audio and no full spectra.

### Requirement 4: Microphone capture

**User Story:** As a technician, I want to record 10 seconds from the phone microphone, so that BANSHEE can listen to the machine.

#### Acceptance Criteria

1. WHEN the user taps the record button, THE Recorder SHALL create and resume the AudioContext synchronously inside that tap handler before awaiting any other asynchronous operation.
2. WHEN the user taps the record button, THE Recorder SHALL call `getUserMedia` with `echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false` and `channelCount: 1`.
3. THE Recorder SHALL read the sample rate from `ctx.sampleRate` and report that value as `fs`.
4. THE Recorder SHALL load the Recorder_Worklet from the plain URL `recorder-worklet.js` served from `public/`, and SHALL NOT load the worklet through a bundler-generated URL.
5. THE Recorder SHALL connect the Recorder_Worklet to a gain node with gain 0, and connect that gain node to the AudioContext destination, so that the worklet keeps receiving audio.
6. WHEN the Recorder_Worklet receives 128-sample chunks, THE Recorder_Worklet SHALL post each chunk to the main thread.
7. WHEN 10 seconds of samples have been captured, THE Recorder SHALL stop automatically and deliver the samples and `fs`.
8. WHEN the user taps stop before 10 seconds have been captured, THE Recorder SHALL stop and deliver the samples captured so far.
9. THE Recorder SHALL provide a cleanup function that stops the media tracks, disconnects the audio nodes and closes the AudioContext, and that can be called any number of times without throwing.
10. IF the AudioContext state is already "closed", THEN THE Recorder cleanup SHALL skip the close call.
11. WHEN the user leaves the Listen_Screen while recording, THE Recorder SHALL run its cleanup function.
12. IF microphone permission is denied or no microphone exists, THEN THE Listen_Screen SHALL display "I can't hear without ears. Allow the microphone, or try a sample." together with buttons for uploading a file and for opening the sample list.
13. THE Seance_App SHALL serve the application over HTTPS in deployment, and IF `getUserMedia` is unavailable, THEN THE Listen_Screen SHALL show the microphone-denied message of criterion 12.

### Requirement 5: Live spectrogram

**User Story:** As a user, I want to see the sound rising like mist while I record, so that I know the phone is hearing something.

#### Acceptance Criteria

1. WHILE recording, THE Spectrogram SHALL render frames from an AnalyserNode with `fftSize` 4096 and `smoothingTimeConstant` 0.
2. THE Spectrogram SHALL map frequency to the vertical or horizontal axis on a logarithmic scale from 20 Hz to 20 kHz.
3. WHILE recording, THE Spectrogram SHALL scroll so that new frames rise upward like mist.
4. THE Spectrogram SHALL normalize brightness against a reference equal to the loudest bin seen recently, and THE Spectrogram SHALL let that reference decay slowly so that both loud and quiet machines produce visible structure.
5. WHILE the user's operating system reports `prefers-reduced-motion: reduce`, THE Spectrogram SHALL render frames without decorative animation beyond the scrolling data itself.
6. THE Spectrogram SHALL render with the Palette (night background, mint glow), using only canvas drawing and no external image assets.
7. FOR ALL magnitude inputs, THE Spectrogram brightness mapping SHALL return a value in the range 0 to 1 (invariant).

### Requirement 6: Listen screen

**User Story:** As a technician, I want clear placement guidance, a progress indicator, and a file upload option, so that I get a usable recording.

#### Acceptance Criteria

1. THE Listen_Screen SHALL display the Spirit_Line "Hold me against the machine. I'm listening…" while recording.
2. THE Listen_Screen SHALL display placement tips: phone flat on the housing, out of the fan's airflow, steady speed for a minute first.
3. WHILE recording, THE Listen_Screen SHALL display a progress bar that reflects elapsed time out of 10 seconds, together with a text label of the elapsed seconds.
4. THE Listen_Screen SHALL display exactly one primary button, and a secondary control for uploading an audio file.
5. WHEN the recording finishes, THE Seance_App SHALL pass the samples and `fs` to the Analysis_Client and show a busy state with the Spirit_Line "Shh… let me think."
6. WHEN the user selects an audio file, THE Audio_Loader SHALL load the file and THE Seance_App SHALL pass the result to the Analysis_Client.
7. IF an uploaded file cannot be decoded, THEN THE Listen_Screen SHALL display a message that the file could not be read and that WAV, M4A and MP3 are supported, together with a "Try again" button.

### Requirement 7: WAV parsing and audio loading

**User Story:** As a user, I want uploaded and sample WAV files analyzed at their true sample rate, so that frequencies are not distorted by resampling.

#### Acceptance Criteria

1. WHEN 16-bit PCM WAV bytes are provided, THE Wav_Parser SHALL return the samples scaled to the range −1 to 1 and the sample rate stored in the file header.
2. WHEN the WAV file has more than one channel, THE Wav_Parser SHALL return the average of all channels as mono.
3. THE Wav_Parser SHALL locate the `fmt ` and `data` chunks by walking the chunk list, skipping unknown chunks (such as `LIST`) and honoring pad bytes of odd-sized chunks.
4. IF the bytes are not a RIFF/WAVE file, or the format is not 16-bit PCM, or the `data` chunk is missing, THEN THE Wav_Parser SHALL return a descriptive error without throwing an uncaught exception.
5. IF the `data` chunk declares more bytes than the file contains, THEN THE Wav_Parser SHALL parse the bytes that are present.
6. FOR ALL Float32Array signals with values in −1 to 1, encoding the signal as 16-bit PCM WAV and then parsing the WAV SHALL return the same sample rate and samples within 1/32768 of the originals (round-trip property).
7. WHEN the Wav_Parser reports an unsupported format, THE Audio_Loader SHALL fall back to `decodeAudioData` and mix the result to mono.
8. THE Audio_Loader SHALL use the sample rate returned by the Wav_Parser or by `decodeAudioData` as `fs` for the analysis.

### Requirement 8: Analysis worker

**User Story:** As a user, I want the app to stay responsive during analysis, so that the interface never freezes.

#### Acceptance Criteria

1. THE Analysis_Client SHALL create the Analysis_Worker with `new Worker(new URL('./workers/analyze.worker.ts', import.meta.url), { type: 'module' })`.
2. THE Analysis_Worker SHALL run all DSP calls (analysis, detector input features, evidence peaks) so that no DSP computation executes on the main thread.
3. WHEN the Analysis_Worker finishes an analysis, THE Analysis_Worker SHALL post back the Analysis with the raw spectrum and envelope spectrum replaced by Thinned_Spectrum values.
4. THE Thinned_Spectrum SHALL keep every bin up to 1 kHz, and above 1 kHz SHALL keep the maximum value of each group of bins together with its frequency.
5. THE Analysis_Worker SHALL post no spectrum array longer than 8 192 points.
6. FOR ALL spectra, the maximum value of the Thinned_Spectrum SHALL equal the maximum value of the original spectrum (invariant).
7. WHEN the Analysis_Worker receives a Sample that has a `baseline` field, THE Seance_App SHALL analyze the baseline file first and pass its `Features` as the baseline to the diagnosis of the Sample file.
8. IF the Analysis_Worker raises an error, THEN THE Seance_App SHALL display a message that the analysis failed, together with a "Try again" button, and SHALL keep the application usable.
9. WHEN the Diagnosis_Screen is left while an analysis is running, THE Analysis_Client SHALL discard the result of that analysis.
10. WHEN a full analysis of a 10 s, 48 kHz recording is requested, THE Analysis_Worker SHALL return the result in under 3 seconds on a mid-range phone.

### Requirement 9: Diagnose function

**User Story:** As a developer, I want a pure function that turns an analysis into findings and a health state, so that the verdict logic is testable without a browser.

#### Acceptance Criteria

1. THE Diagnose_Function SHALL run every detector in `registry` with the Analysis, the MachineProfile and the optional Baseline_Features.
2. THE Diagnose_Function SHALL order the non-null findings using the existing `rankFindings` function.
3. WHEN at least one finding has `severity` equal to "alarm", THE Diagnose_Function SHALL return the Health_State *Wailing*.
4. WHEN at least one finding has `family` equal to "bearing" and `confidence` of at least 0.5, THE Diagnose_Function SHALL return the Health_State *Wailing*, regardless of the `severity` field of that finding.
5. WHEN at least one finding exists and neither criterion 3 nor criterion 4 applies, THE Diagnose_Function SHALL return the Health_State *Whispering*.
6. WHEN no finding exists, THE Diagnose_Function SHALL return the Health_State *Silent*.
7. WHEN the baseline is absent and the machine is the user's own machine, THE Diagnose_Function SHALL add the note "No healthy fingerprint yet. Save one so I can judge shaft faults."
8. WHEN the baseline is absent and the machine is a Sample, THE Diagnose_Function SHALL add no note about the missing baseline.
9. WHEN the Analysis `speedConfidence` is "low", THE Diagnose_Function SHALL add a note that the speed could not be measured and the nameplate speed was used.
10. WHEN twice the estimated shaft speed lies within 1.5 FFT bins of a mains-hum line `m·2·lineHz`, THE Diagnose_Function SHALL add a note that the 2× component sits on the mains hum.
11. WHEN a baseline exists, no finding exists, and all tonal orders have moved together by more than 6 dB relative to the baseline, THE Diagnose_Function SHALL add a note that the overall level changed and that the phone placement should be checked.
12. FOR ALL Analysis inputs, THE Diagnose_Function SHALL return identical output when called twice with the same inputs (determinism).
13. FOR ALL lists of findings, adding an additional finding SHALL NOT lower the Health_State under the rules of criteria 3 to 6 (monotonicity: Silent ≤ Whispering ≤ Wailing).
14. THE Diagnose_Function SHALL be pure and SHALL NOT import any DOM, React or Web Worker API.

### Requirement 10: Diagnosis screen

**User Story:** As a technician, I want a clear verdict with reasons and actions, so that I know what to do about the machine.

#### Acceptance Criteria

1. THE Diagnosis_Screen SHALL display the title "The Banshee speaks" and the Health_State as text, an icon and a color from the Palette (mint for Silent, amber for Whispering, red for Wailing).
2. WHEN the Health_State is *Silent*, THE Diagnosis_Screen SHALL display the Spirit_Line "Shh… the machine is whispering." or an equivalent line that states that nothing alarming was heard.
3. WHEN the Health_State is *Whispering*, THE Diagnosis_Screen SHALL display a Spirit_Line that states that the machine is whispering and that it should be watched.
4. WHEN the Health_State is *Wailing*, THE Diagnosis_Screen SHALL display the Spirit_Line "It's wailing. Here's why."
5. THE Diagnosis_Screen SHALL display the measured shaft speed in rpm together with its confidence ("high" or "low").
6. WHEN the speed confidence is "low", THE Diagnosis_Screen SHALL state that the nameplate speed is used.
7. THE Diagnosis_Screen SHALL display one Finding_Card per finding, in the order returned by the Diagnose_Function.
8. THE Finding_Card SHALL display the fault name, the explanation, a confidence bar with a numeric percentage, the recommended action, and a link labelled "Read in the Grimoire" that opens the Grimoire page whose id equals the finding's `faultId`.
9. WHEN a finding is flagged as also possible, THE Diagnosis_Screen SHALL list that finding under the heading "Also possible" after the primary findings.
10. THE Diagnosis_Screen SHALL display every note returned by the Diagnose_Function.
11. THE Diagnosis_Screen SHALL display two Evidence_Charts: the raw spectrum with markers at 1×, 2× and 3×, and the envelope spectrum with markers at BPFO and BPFI and at the evidence peaks of the findings.
12. WHEN the MachineProfile has no bearing, THE Diagnosis_Screen SHALL replace the envelope chart with a message that the bearing check needs bearing geometry.
13. THE Diagnosis_Screen SHALL display the disclaimer "BANSHEE is a screening tool, not a calibrated vibration analyzer. Confirm critical machines with a vibration specialist."
14. WHEN the machine is a user's own machine, THE Diagnosis_Screen SHALL display a "Save as healthy fingerprint" button that stores the current Features as Baseline_Features for that machine.
15. WHEN the machine is a Sample, THE Diagnosis_Screen SHALL NOT display the "Save as healthy fingerprint" button.
16. WHEN the machine is a Sample or a Ghost Lab ghost with `simulated` equal to true, THE Diagnosis_Screen SHALL label the result "Simulated".
17. WHEN the Health_State is *Wailing*, THE Diagnosis_Screen SHALL play a visual wail animation, and no sound unless the user has enabled sound.
18. THE Diagnosis_Screen SHALL display exactly one primary button.

### Requirement 11: Evidence charts

**User Story:** As a technician or student, I want to see where the evidence lies on the spectrum, so that I can trust the verdict.

#### Acceptance Criteria

1. THE Evidence_Chart SHALL render as SVG without a chart library.
2. THE Evidence_Chart SHALL plot amplitude in dB over a vertical range of 70 dB below the highest plotted value.
3. THE Evidence_Chart SHALL draw labelled markers at the given frequencies, and each marker SHALL carry a text label in addition to color.
4. WHEN a finding is present, THE Evidence_Chart SHALL highlight the evidence peaks of that finding with the accent color of its severity.
5. FOR ALL spectra and frequency ranges, every plotted point SHALL lie inside the chart's drawing area (invariant).
6. THE Evidence_Chart SHALL provide a text alternative that lists the marker labels and frequencies.
7. IF the spectrum contains zero or non-finite values, THEN THE Evidence_Chart SHALL clamp them to the lower bound of the 70 dB range instead of producing invalid SVG coordinates.

### Requirement 12: Engineer mode

**User Story:** As a professional, I want exact numbers instead of the narrative, so that I can verify the diagnosis.

#### Acceptance Criteria

1. THE Seance_App SHALL provide an Engineer_Mode toggle reachable from the Menu and from the Diagnosis_Screen.
2. WHEN Engineer_Mode is enabled, THE Diagnosis_Screen SHALL display for each finding the score, the threshold, and every evidence frequency with its prominence in dB.
3. WHEN Engineer_Mode is enabled, THE Diagnosis_Screen SHALL display the envelope band in Hz, the envelope kurtosis, and the CFAR threshold.
4. WHEN Engineer_Mode is enabled, THE Diagnosis_Screen SHALL display the quality numbers: duration in seconds, clipped flag and RMS in dBFS.
5. WHEN Engineer_Mode is enabled, THE Diagnosis_Screen SHALL display a table of the shaft orders with the level L in dB and the prominence P in dB for every order k.
6. WHEN Engineer_Mode is enabled, THE Seance_App SHALL replace the Spirit and its narrative lines with plain technical labels.
7. THE Storage SHALL persist the Engineer_Mode setting so that it survives a reload.

### Requirement 13: Quality problems

**User Story:** As a user, I want to be told when my recording is unusable and how to fix it, so that I do not trust a bad verdict.

#### Acceptance Criteria

1. IF the recording RMS is below −60 dBFS, THEN THE Diagnosis_Screen SHALL replace the verdict with the message "Even a ghost can't hear that. Move closer." and a "Try again" button.
2. IF more than 0.1 % of the samples have an absolute value of 0.999 or more, THEN THE Diagnosis_Screen SHALL replace the verdict with the message "You're shouting at me! Move the phone back a little." and a "Try again" button.
3. IF the recording is shorter than 8 seconds, THEN THE Diagnosis_Screen SHALL replace the verdict with the message "That séance ended too soon. Give me 10 seconds." and a "Try again" button.
4. WHEN a Quality_Problem is shown, THE Diagnosis_Screen SHALL show no Health_State and no finding cards.
5. WHEN more than one Quality_Problem applies, THE Diagnosis_Screen SHALL show the message of the first applicable problem in this order: too short, clipped, too quiet.
6. WHEN the user activates "Try again", THE Seance_App SHALL open the Listen_Screen for the same machine.
7. THE Seance_App SHALL apply the same thresholds as `src/dsp/quality.ts` and SHALL NOT duplicate threshold constants outside that module.

### Requirement 14: Grimoire screen

**User Story:** As a user, I want to read why each fault happens and what to do, so that I learn from the diagnosis.

#### Acceptance Criteria

1. THE Grimoire_Screen SHALL load pages at build time with `import.meta.glob('/grimoire/*.md', { query: '?raw', import: 'default', eager: true })`.
2. THE Grimoire_Screen SHALL skip the file `_TEMPLATE.md`.
3. THE Grimoire_Screen SHALL parse the frontmatter of each page and render the four sections of the page.
4. THE Grimoire_Screen SHALL render page content as React text elements and SHALL NOT use `dangerouslySetInnerHTML` or any other HTML injection.
5. THE Grimoire_Screen SHALL list all pages by title and open a page when the user selects it.
6. WHEN the Seance_App opens the Grimoire_Screen from a "Read in the Grimoire" link, THE Grimoire_Screen SHALL show the page whose id equals the finding's `faultId`.
7. IF a page has malformed frontmatter, THEN THE Grimoire_Screen SHALL show the page body without the frontmatter and SHALL NOT crash.
8. FOR ALL page text containing HTML tags or script markup, THE Grimoire_Screen SHALL display the markup as literal text (no element created from the markup).

### Requirement 15: Ghost Lab

**User Story:** As a student or demo presenter, I want to synthesize a fault at chosen settings and see it diagnosed, so that I can learn and show how BANSHEE works.

#### Acceptance Criteria

1. THE Ghost_Lab_Screen SHALL provide inputs for the fault (one per registry entry), the speed in rpm from 600 to 2900, the SNR in dB from −10 to 10, and the severity.
2. WHEN the user starts a ghost, THE Ghost_Lab_Screen SHALL synthesize the signal with the ghost recipe of the chosen fault, play it through an AudioContext created inside the user's tap, and then run the diagnosis.
3. WHEN the ghost is analyzed, THE Diagnosis_Screen SHALL label the result "Simulated".
4. WHEN the user selects an rpm or SNR outside the allowed range, THE Ghost_Lab_Screen SHALL clamp the value to the nearest allowed bound.
5. THE Ghost_Lab_Screen SHALL generate the same signal for the same fault, rpm, SNR, severity and seed (determinism).
6. WHERE the ghost recipe of a fault does not accept a speed, SNR or severity option, THE Ghost_Lab_Screen SHALL derive the profile with the chosen rpm and SHALL pass only the options the recipe supports, without editing any file in `src/ghosts/`. The mapping from the chosen rpm and severity to recipe options is a design-phase decision made inside UI code.
7. WHEN the ghost is analyzed, THE Seance_App SHALL treat the machine as a Sample-like machine, display no "Save as healthy fingerprint" button, and add no missing-baseline note.

### Requirement 16: Menu and navigation

**User Story:** As a user, I want secondary features one level down, so that the main flow stays simple.

#### Acceptance Criteria

1. THE Menu SHALL list Grimoire, Ghost Lab, Engineer mode and a link back to the home screen.
2. THE Seance_App SHALL keep the main flow (Seance_Screen, Machine_Card_Screen, Listen_Screen, Diagnosis_Screen) free of links to Grimoire and Ghost Lab other than via the Menu and the "Read in the Grimoire" link.
3. WHEN the user activates the browser back action, THE Seance_App SHALL return to the previous screen without leaving the application.
4. IF the user opens an unknown route, THEN THE Seance_App SHALL show the Seance_Screen with a Spirit_Line that states the page could not be found.

### Requirement 17: Visual design and spirit

**User Story:** As a user, I want a dark gothic but professional interface with a friendly ghost, so that the tool is memorable and easy.

#### Acceptance Criteria

1. THE Seance_App SHALL use the Palette: night `#0b1016` as background, `#18232f` for panels, `#ece6d8` for text, `#6fe3c8` for Silent and primary buttons, `#e8b85c` for Whispering, and `#ff5a5f` only for Wailing.
2. THE Seance_App SHALL use a serif stack (Palatino, Georgia) for headings and Spirit_Lines, and a system sans-serif stack for body text, and SHALL load no external fonts.
3. THE Seance_App SHALL render all primary and secondary buttons as pills with a minimum height of 48 px.
4. THE Seance_App SHALL render panels with rounded corners and a glow instead of a hard border.
5. THE Seance_App SHALL meet a text contrast ratio of at least 4.5:1 for body text and 3:1 for large text against its background (WCAG AA).
6. THE Seance_App SHALL convey every state (Silent, Whispering, Wailing, errors) by text and icon in addition to color.
7. THE Spirit SHALL be an original inline SVG with two eyes and a flowing tail, and THE Seance_App SHALL use no copyrighted image, font or audio asset.
8. THE Spirit SHALL float gently while idle.
9. WHEN the Health_State is *Wailing*, THE Spirit SHALL pulse quickly with a red glow.
10. WHILE `prefers-reduced-motion: reduce` is active, THE Seance_App SHALL disable the floating, pulsing and wail animations.
11. THE Seance_App SHALL set the document title to "BANSHEE — hear the wail before the machine dies".
12. THE Seance_App SHALL provide a favicon that shows the Spirit.
13. THE Seance_App SHALL display every interface text in English.
14. THE Seance_App SHALL lay out all screens without horizontal scrolling at a viewport width of 390 px, and SHALL keep every control reachable with one hand.

### Requirement 18: Honesty and privacy statements

**User Story:** As a factory owner, I want the app to say plainly that audio stays on my device and that it is only a screening tool, so that I can trust and use it appropriately.

#### Acceptance Criteria

1. THE Seance_App SHALL perform all analysis on the device and SHALL send no audio data over the network.
2. THE Seance_App SHALL make no network request other than loading its own static assets and `public/samples` files.
3. THE Seance_App SHALL label every result produced from a simulated signal as "Simulated".
4. THE Seance_App SHALL display the screening-tool disclaimer on the Diagnosis_Screen.
5. THE Seance_App SHALL display the message "Private by design: the audio never leaves your phone." on the Seance_Screen.

### Requirement 19: Protected code and project constraints

**User Story:** As the maintainer, I want the UI work to leave the validated DSP core untouched, so that the golden properties keep holding.

#### Acceptance Criteria

1. THE Seance_UI implementation SHALL NOT modify any file under `src/dsp/`, `src/ghosts/` or `tests/golden/`.
2. WHEN `npm run guard:golden` is run after the implementation, THE guard SHALL exit with code 0.
3. WHEN `npm run typecheck` is run after the implementation, THE TypeScript compiler SHALL report no errors in strict mode.
4. WHEN `npm test` is run after the implementation, THE fast suite SHALL pass, including all golden properties.
5. THE Seance_App SHALL use functional React components and hooks, named exports (default exports only for React pages), and no global state library.
6. THE Seance_App SHALL run as a static site without a backend, paid API or API key.

### Requirement 20: Automated tests

**User Story:** As a developer, I want automated tests for the logic that must not break, so that regressions are caught quickly.

#### Acceptance Criteria

1. THE test suite SHALL include unit tests for the Wav_Parser covering mono 16-bit PCM, stereo mixdown, unknown chunks before `data`, odd-sized chunks with pad bytes, a truncated `data` chunk, a non-RIFF input, and a non-16-bit input.
2. THE test suite SHALL include a property test for the Wav_Parser round trip with `numRuns` read from `process.env.PROPERTY_RUNS` (default 25) and `seed: 42`.
3. THE test suite SHALL include unit tests for the Diagnose_Function covering the mapping to *Silent*, *Whispering* and *Wailing*, the bearing-confidence rule, and each note of Requirement 9.
4. THE test suite SHALL include unit tests for the Thinned_Spectrum covering the 1 kHz boundary, the maximum-preserving property and the maximum array length.
5. THE test suite SHALL include unit tests for the Storage covering a throwing localStorage, corrupt JSON and the round trip of a MachineProfile.
6. THE test suite SHALL include a unit test that renders Grimoire text containing `<script>` markup and verifies that no script element is created.
7. THE test suite SHALL include a unit test that verifies that the Recorder cleanup function can be called twice without throwing, using a mocked AudioContext.

### Requirement 21: End-to-end verification

**User Story:** As a maintainer, I want an end-to-end check in a real browser, so that the shipped build works on a phone-sized screen.

#### Acceptance Criteria

1. WHEN `npm run build` completes and `npm run preview` is running, THE Playwright check SHALL open the application at a viewport of 390×844.
2. WHEN the Playwright check clicks the Sample titled "Outer race defect, 6205 at 1450 rpm — SIMULATED", THE Diagnosis_Screen SHALL show the Health_State *Wailing*, and the first Finding_Card SHALL be the `bearing-outer-race` finding.
3. WHEN the Playwright check clicks the Sample titled "Imbalanced motor — SIMULATED", THE Diagnosis_Screen SHALL show a finding with `faultId` "imbalance".
4. WHEN the Playwright check opens the Grimoire_Screen and the Ghost_Lab_Screen, THE browser console SHALL contain no errors.
5. THE Seance_App SHALL display each Sample title exactly as written in `public/samples/samples.json`, so that the Playwright check can select Samples by those titles, and THE implementation SHALL leave every title in `samples.json` unchanged.
6. THE Playwright check SHALL record the console messages of the whole run and fail IF any message has the level "error".
