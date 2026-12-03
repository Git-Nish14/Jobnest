"use client";

import { T } from "@/components/locale-provider";
import { useState, useRef, useCallback, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useWatch, useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Upload, X, FileText, Sparkles, Link, AlignLeft, ExternalLink, ChevronDown } from "lucide-react";
import { ApplicationJsonImport } from "./application-json-import";
import { AtsProviderIcon } from "@/components/ui/brand-icons";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { uploadVersionedFile } from "@/lib/utils/storage";
import { applicationSchema, type ApplicationFormData } from "@/lib/validations/application";
import { getNetworkErrorMessage } from "@/lib/utils/fetch-retry";
import { APPLICATION_STATUSES, APPLICATION_SOURCES, APPLICATION_PROVIDERS } from "@/config";
import { COMPANY_TIERS } from "@/types/application";
import type { JobApplication } from "@/types";
import styles from "./application-form.module.css";
import {
  Button,
  Input,
  Label,
  Textarea,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui";

interface ExistingDoc {
  id: string;
  label: string;
  storage_path: string;
  original_name: string | null;
}

interface ApplicationFormProps {
  application?: JobApplication;
  userId: string;
  initialDocuments?: ExistingDoc[];
}

type FormSection = "details" | "tracking" | "context" | "documents";

const OPTIONAL_FIELD_SECTIONS: Partial<Record<keyof ApplicationFormData, FormSection>> = {
  job_id: "details",
  job_url: "details",
  salary_range: "details",
  location: "details",
  source: "tracking",
  ats_provider: "tracking",
  company_tier: "tracking",
  requires_sponsorship: "tracking",
  notes: "context",
  job_description: "context",
};

function subscribeToMobile(callback: () => void) {
  const query = window.matchMedia("(max-width: 767px)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function FormSelect({
  id, value, onValueChange, options, placeholder, allowEmpty = false, renderOption,
}: {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly string[];
  placeholder: string;
  allowEmpty?: boolean;
  renderOption?: (option: string) => ReactNode;
}) {
  const isMobile = useSyncExternalStore(
    subscribeToMobile,
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false,
  );

  if (isMobile) {
    return (
      <div className={styles.nativeSelect}>
        <select id={id} value={value} onChange={(event) => onValueChange(event.target.value)}>
          {allowEmpty && <option value=""><T>Not specified</T></option>}
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
        <ChevronDown aria-hidden="true" size={16} />
      </div>
    );
  }

  return (
    <Select value={value} onValueChange={(next) => onValueChange(next === "__none__" ? "" : next)}>
      <SelectTrigger id={id}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {allowEmpty && <SelectItem value="__none__"><T>— Not specified —</T></SelectItem>}
        {options.map((option) => (
          <SelectItem key={option} value={option}>{renderOption?.(option) ?? option}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function OptionalSection({
  section, title, summary, expanded, onToggle, children,
}: {
  section: FormSection;
  title: string;
  summary: string;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section className={styles.optionalSection} data-section={section}>
      <button
        type="button"
        className={styles.sectionToggle}
        aria-expanded={expanded}
        aria-controls={`form-${section}`}
        onClick={onToggle}
      >
        <span><span className={styles.sectionTitle}>{title}</span><span className={styles.sectionSummary}>{summary}</span></span>
        <ChevronDown aria-hidden="true" size={18} />
      </button>
      <div id={`form-${section}`} className={`${styles.sectionFields} space-y-6`} data-expanded={expanded}>
        {children}
      </div>
    </section>
  );
}

export function ApplicationForm({ application, userId, initialDocuments }: ApplicationFormProps) {
  const router = useRouter();
  const isEditing = !!application;
  const submittingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [expandedSections, setExpandedSections] = useState<Set<FormSection>>(() => new Set());
  const [showImportOptions, setShowImportOptions] = useState(false);

  const [resumeUpload, setResumeUpload] = useState<{ file: File; path: string } | null>(null);
  const [resumeUploading, setResumeUploading] = useState(false);
  const [coverLetterUpload, setCoverLetterUpload] = useState<{ file: File; path: string } | null>(null);
  const [coverLetterUploading, setCoverLetterUploading] = useState(false);
  const [glassdoorRating, setGlassdoorRating] = useState<number | null>(
    application?.glassdoor_rating ?? null
  );

  // Pre-populate file slots from application_documents (new-style apps have resume_path=null)
  const existingResume = initialDocuments?.find((d) => d.label === "Resume") ?? null;
  const existingCoverLetter = initialDocuments?.find((d) => d.label === "Cover Letter") ?? null;
  // Guard to preserve legacy resume_path display for apps created before the doc-store migration
  const isNewApp = application ? new Date(application.created_at) >= new Date("2026-06-12") : true;

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ApplicationFormData>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(applicationSchema) as any,
    // Optional sections stay mounted; reveal invalid fields before moving focus.
    shouldFocusError: false,
    defaultValues: {
      company: application?.company || "",
      position: application?.position || "",
      status: application?.status || "Applied",
      applied_date:
        application?.applied_date || new Date().toISOString().split("T")[0],
      job_id: application?.job_id || "",
      job_url: application?.job_url || "",
      salary_range: application?.salary_range || "",
      location: application?.location || "",
      notes: application?.notes || "",
      job_description: application?.job_description || "",
      source: (application?.source as ApplicationFormData["source"]) || "",
      ats_provider: (application?.ats_provider as ApplicationFormData["ats_provider"]) || "",
      requires_sponsorship: application?.requires_sponsorship ?? false,
      company_tier: (application?.company_tier as ApplicationFormData["company_tier"]) || "",
    },
  });

  const currentStatus   = useWatch({ control, name: "status" });
  const currentSource   = useWatch({ control, name: "source" });
  const currentProvider = useWatch({ control, name: "ats_provider" });
  const currentTier     = useWatch({ control, name: "company_tier" });
  const watchedCompany  = useWatch({ control, name: "company" });
  const watchedPosition = useWatch({ control, name: "position" });
  const watchedLocation = useWatch({ control, name: "location" });
  const watchedSalary = useWatch({ control, name: "salary_range" });
  const watchedJobUrl = useWatch({ control, name: "job_url" });
  const watchedNotes = useWatch({ control, name: "notes" });
  const watchedDescription = useWatch({ control, name: "job_description" });

  const toggleSection = (section: FormSection) => {
    setExpandedSections((previous) => {
      const next = new Set(previous);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  };

  const onInvalid = (fieldErrors: FieldErrors<ApplicationFormData>) => {
    const invalidFields = Object.keys(fieldErrors) as (keyof ApplicationFormData)[];
    setExpandedSections((previous) => {
      const next = new Set(previous);
      invalidFields.forEach((field) => {
        const section = OPTIONAL_FIELD_SECTIONS[field];
        if (section) next.add(section);
      });
      return next;
    });
    requestAnimationFrame(() => {
      const field = invalidFields
        .flatMap((key) => Array.from(formRef.current?.querySelectorAll<HTMLElement>(`[id="${key}"], [id="${key}-desktop"]`) ?? []))
        .find((element) => element && element.getClientRects().length > 0);
      field?.focus();
      field?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  };

  // ── Duplicate detection ──────────────────────────────────────────────────
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);

  useEffect(() => {
    const company  = watchedCompany?.trim();
    const position = watchedPosition?.trim();
    if (!company || !position || company.length < 2 || position.length < 2) {
      // Discard a previous API result when there is no valid duplicate-check query.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDuplicateWarning(null);
      return;
    }

    const timer = setTimeout(async () => {
      const supabase = createClient();
      // Each chained method returns a new builder instance — must capture it.
      let query = supabase
        .from("job_applications")
        .select("id, status")
        .eq("user_id", userId) // defence-in-depth on top of RLS
        .ilike("company", company)
        .ilike("position", position)
        .limit(3);

      // Exclude current application when editing
      if (application?.id) query = query.neq("id", application.id);

      const { data } = await query;
      if (data && data.length > 0) {
        const existing = data[0];
        setDuplicateWarning(
          `You already have an application for this role (status: ${existing.status}). Submitting will create a separate entry.`
        );
      } else {
        setDuplicateWarning(null);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [watchedCompany, watchedPosition, application?.id, userId]);

  // ── JD Parser ────────────────────────────────────────────────────────────
  const [parseModalOpen, setParseModalOpen] = useState(false);
  const [parseTab, setParseTab] = useState<"url" | "text">("url");
  const [parseUrl, setParseUrl] = useState("");
  const [parseText, setParseText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const handleParse = useCallback(async () => {
    setParseError(null);
    setParsing(true);
    try {
      const body = parseTab === "url"
        ? { url: parseUrl.trim() }
        : { text: parseText.trim() };
      const res = await fetch("/api/applications/parse-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json() as {
        company?: string | null;
        position?: string | null;
        location?: string | null;
        salary_range?: string | null;
        job_description?: string | null;
        fetchFailed?: boolean;
        error?: string;
      };

      if (data.fetchFailed) {
        setParseTab("text");
        setParseError(data.error ?? "Couldn't fetch that URL — paste the text instead.");
        setParsing(false);
        return;
      }
      if (!res.ok) {
        setParseError(data.error ?? "Failed to parse. Please try again.");
        setParsing(false);
        return;
      }

      // Pre-fill form fields with extracted values
      if (data.company)         setValue("company",         data.company);
      if (data.position)        setValue("position",        data.position);
      if (data.location)        setValue("location",        data.location ?? "");
      if (data.salary_range)    setValue("salary_range",    data.salary_range ?? "");
      if (data.job_description) setValue("job_description", data.job_description);

      setParseModalOpen(false);
      setParseUrl("");
      setParseText("");
      toast.success("Job posting imported — review and edit the fields below.");
    } catch {
      setParseError("Request failed. Check your connection and try again.");
    } finally {
      setParsing(false);
    }
  }, [parseTab, parseUrl, parseText, setValue, setParseError, setParsing, setParseModalOpen, setParseUrl, setParseText]);

  const onSubmit = async (data: ApplicationFormData) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    const supabase = createClient();

    try {
      let applicationId = application?.id;

      // Clean up empty strings to null
      const cleanData = {
        ...data,
        job_id: data.job_id || null,
        job_url: data.job_url || null,
        salary_range: data.salary_range || null,
        location: data.location || null,
        notes: data.notes || null,
        job_description: data.job_description || null,
        // Strip the "__none__" sentinel in case it survived the onValueChange mapping.
        // Cast through string: TypeScript knows "__none__" is outside the source union,
        // but we guard against it at runtime for defence-in-depth.
        source: ((data.source as string) === "__none__" ? null : data.source) || null,
        ats_provider: ((data.ats_provider as string) === "__none__" ? null : data.ats_provider) || null,
        company_tier: ((data.company_tier as string) === "__none__" ? null : data.company_tier) || null,
        glassdoor_rating: glassdoorRating,
      };

      if (isEditing) {
        const { error: updateError } = await supabase
          .from("job_applications")
          .update({
            ...cleanData,
            updated_at: new Date().toISOString(),
          })
          .eq("id", application.id)
          .eq("user_id", userId); // defence-in-depth on top of RLS

        if (updateError) throw updateError;
        toast.success("Application updated successfully");
      } else {
        const { data: newApp, error: insertError } = await supabase
          .from("job_applications")
          .insert({
            ...cleanData,
            user_id: userId,
          })
          .select()
          .single();

        if (insertError) throw insertError;
        applicationId = newApp.id;
        toast.success("Application created successfully");
      }

      // Attach pre-uploaded files — storage upload happened on file pick,
      // so here we only write the application_documents DB rows.
      if (resumeUpload && applicationId) {
        await supabase.from("application_documents")
          .update({ is_current: false })
          .eq("application_id", applicationId)
          .eq("user_id", userId)
          .eq("label", "Resume")
          .eq("is_current", true);
        await supabase.from("application_documents").insert({
          application_id: applicationId,
          user_id:        userId,
          label:          "Resume",
          storage_path:   resumeUpload.path,
          mime_type:      resumeUpload.file.type,
          size_bytes:     resumeUpload.file.size,
          is_current:     true,
          is_master:      false,
          original_name:  resumeUpload.file.name.replace(/[\x00-\x1f\x7f]/g, "").trim() ||
                          (resumeUpload.file.type.includes("pdf") ? "resume.pdf" : "resume.docx"),
        });
      }

      if (coverLetterUpload && applicationId) {
        await supabase.from("application_documents")
          .update({ is_current: false })
          .eq("application_id", applicationId)
          .eq("user_id", userId)
          .eq("label", "Cover Letter")
          .eq("is_current", true);
        await supabase.from("application_documents").insert({
          application_id: applicationId,
          user_id:        userId,
          label:          "Cover Letter",
          storage_path:   coverLetterUpload.path,
          mime_type:      coverLetterUpload.file.type,
          size_bytes:     coverLetterUpload.file.size,
          is_current:     true,
          is_master:      false,
          original_name:  coverLetterUpload.file.name.replace(/[\x00-\x1f\x7f]/g, "").trim() ||
                          (coverLetterUpload.file.type.includes("pdf") ? "cover_letter.pdf" : "cover_letter.docx"),
        });
      }

      router.push("/applications");
      router.refresh();
    } catch (err) {
      toast.error(getNetworkErrorMessage(err));
    } finally {
      submittingRef.current = false;
    }
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "resume" | "coverLetter"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be less than 5MB");
      return;
    }

    const ALLOWED_TYPES: Record<string, string> = {
      "application/pdf": "PDF",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
    };
    if (!ALLOWED_TYPES[file.type]) {
      toast.error("Only PDF and DOCX files are allowed");
      return;
    }

    // Client-side magic-byte check (defence-in-depth). Direct uploads go straight
    // to Supabase Storage from the browser; URL-import uploads are re-validated
    // server-side via validateMagicBytes. Both paths rely on this client check
    // as the primary gate for direct uploads.
    // PDF: %PDF = 0x25 0x50 0x44 0x46
    // DOCX: PK ZIP = 0x50 0x4B 0x03 0x04
    const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    const isPDF  = header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;
    const isDOCX = header[0] === 0x50 && header[1] === 0x4B && header[2] === 0x03 && header[3] === 0x04;
    if (!isPDF && !isDOCX) {
      toast.error(`File does not appear to be a valid ${ALLOWED_TYPES[file.type]} — upload rejected`);
      return;
    }

    const isResume = type === "resume";

    // Bug fix: if the user picks a replacement file without clicking X, clean up
    // the previously staged upload so it doesn't orphan in storage.
    const existing = isResume ? resumeUpload : coverLetterUpload;
    if (existing) {
      const supabaseCleanup = createClient();
      supabaseCleanup.storage.from("documents").remove([existing.path]).catch(() => {});
    }

    if (isResume) setResumeUploading(true);
    else setCoverLetterUploading(true);

    try {
      const supabase = createClient();
      let storagePath: string;

      if (isEditing && application?.id) {
        // Edit mode: upload directly to the application's versioned folder.
        storagePath = await uploadVersionedFile(
          supabase, userId, application.id,
          isResume ? "Resume" : "Cover Letter", file,
        );
      } else {
        // New-app mode: no applicationId yet — upload to a library staging folder.
        // The download proxy allows library-scoped paths via user-folder check only,
        // so the file is accessible immediately and the DB row will carry the real
        // application_id once the application is created on submit.
        storagePath = await uploadVersionedFile(
          supabase, userId, "library",
          isResume ? "draft-resume" : "draft-cover", file,
        );
      }

      if (isResume) setResumeUpload({ file, path: storagePath });
      else setCoverLetterUpload({ file, path: storagePath });

      toast.success(`${isResume ? "Resume" : "Cover letter"} uploaded`);
    } catch (err) {
      toast.error(`Upload failed — ${getNetworkErrorMessage(err)}`);
    } finally {
      if (isResume) setResumeUploading(false);
      else setCoverLetterUploading(false);
    }
  };

  const removeFile = (type: "resume" | "coverLetter") => {
    const isResume = type === "resume";
    const upload = isResume ? resumeUpload : coverLetterUpload;
    if (upload) {
      // Best-effort storage cleanup to avoid orphaned files
      const supabase = createClient();
      supabase.storage.from("documents").remove([upload.path]).catch(() => {});
    }
    if (isResume) setResumeUpload(null);
    else setCoverLetterUpload(null);
  };

  return (
    <div className={`db-content-card application-form-card ${styles.card}`}>
      <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <h2 className="db-headline text-[1.75rem] font-semibold leading-tight text-[#1a1c1b] dark:text-white sm:text-2xl">
            {isEditing ? "Edit Application" : "New Application"}
          </h2>
          <p className={`mt-1 text-sm text-[#55433d] dark:text-white/65 ${styles.helperText}`}>
            {isEditing ? "Keep this opportunity accurate and actionable." : "Save the essentials first. You can add the rest anytime."}
          </p>
        </div>
        {!isEditing && (
          <div className={styles.importOptions}>
            <button
              type="button"
              className={styles.importToggle}
              aria-expanded={showImportOptions}
              aria-controls="application-import-options"
              onClick={() => setShowImportOptions((current) => !current)}
            >
              <Sparkles size={16} aria-hidden="true" />
              <T>Autofill this application</T>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            <div id="application-import-options" className={styles.importButtons} data-expanded={showImportOptions}>
          <div className="application-import-actions flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5"
              onClick={() => { setParseModalOpen(true); setParseError(null); }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <T>Import from job posting</T>
            </Button>

            {/* JSON import */}
            <ApplicationJsonImport
              onImport={(importedData, fieldsImported) => {
                (Object.entries(importedData) as [keyof ApplicationFormData, ApplicationFormData[keyof ApplicationFormData]][]).forEach(
                  ([key, value]) => setValue(key, value as never)
                );
                toast.success(
                  fieldsImported.length > 0
                    ? `${fieldsImported.length} fields imported: ${fieldsImported.join(", ")}`
                    : "No fields imported."
                );
              }}
            />
          </div>
            </div>
          </div>
        )}
      </div>

        <form
          id="application-form"
          ref={formRef}
          noValidate
          onSubmit={(event) => void handleSubmit(onSubmit, onInvalid)(event)}
          className={`application-form space-y-6 pb-4 md:pb-0 ${styles.form}`}
          style={isSubmitting ? { opacity: 0.65, pointerEvents: "none" } : undefined}
        >
          {/* Company & Position */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="company"><T>Company *</T></Label>
              <Input
                id="company"
                placeholder="e.g., Google"
                {...register("company")}
                className={errors.company ? "border-destructive" : ""}
                aria-invalid={!!errors.company}
                aria-describedby={errors.company ? "company-error" : undefined}
              />
              {errors.company && (
                <p id="company-error" className="text-sm text-destructive">
                  {errors.company.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="position"><T>Position *</T></Label>
              <Input
                id="position"
                placeholder="e.g., Software Engineer"
                {...register("position")}
                className={errors.position ? "border-destructive" : ""}
                aria-invalid={!!errors.position}
                aria-describedby={errors.position ? "position-error" : undefined}
              />
              {errors.position && (
                <p id="position-error" className="text-sm text-destructive">
                  {errors.position.message}
                </p>
              )}
              {duplicateWarning && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-lg px-3 py-2 flex items-start gap-1.5">
                  <span className="shrink-0 mt-0.5">⚠</span>
                  {duplicateWarning}
                </p>
              )}
            </div>
          </div>

          {/* Status, Source & Date */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="status"><T>Status</T></Label>
              <FormSelect
                id="status"
                value={currentStatus}
                onValueChange={(value) =>
                  setValue("status", value as ApplicationFormData["status"], { shouldDirty: true, shouldValidate: true })
                }
                options={APPLICATION_STATUSES}
                placeholder="Select status"
              />
            </div>
            <div className="hidden space-y-2 md:block">
              <Label htmlFor="source-desktop"><T>Source</T></Label>
              <FormSelect
                id="source-desktop"
                value={currentSource || ""}
                onValueChange={(value) =>
                  setValue("source", value as ApplicationFormData["source"], { shouldDirty: true, shouldValidate: true })
                }
                options={APPLICATION_SOURCES}
                placeholder="Where did you find it?"
                allowEmpty
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="applied_date"><T>Applied Date</T></Label>
              <Input
                id="applied_date"
                type="date"
                {...register("applied_date")}
                className={errors.applied_date ? "border-destructive" : ""}
                aria-invalid={!!errors.applied_date}
                aria-describedby={errors.applied_date ? "applied-date-error" : undefined}
              />
              {errors.applied_date && (
                <p id="applied-date-error" className="text-sm text-destructive">
                  {errors.applied_date.message}
                </p>
              )}
            </div>
          </div>

          <OptionalSection
            section="tracking"
            title="Tracking & company"
            summary={[currentSource, currentProvider, currentTier].filter(Boolean).join(" · ") || "Source, portal, company tier & sponsorship"}
            expanded={expandedSections.has("tracking")}
            onToggle={() => toggleSection("tracking")}
          >
            <div className="space-y-2 md:hidden">
              <Label htmlFor="source"><T>Source</T></Label>
              <FormSelect
                id="source"
                value={currentSource || ""}
                onValueChange={(value) => setValue("source", value as ApplicationFormData["source"], { shouldDirty: true, shouldValidate: true })}
                options={APPLICATION_SOURCES}
                placeholder="Where did you find it?"
                allowEmpty
              />
            </div>

          {/* Provider */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="ats_provider"><T>Application Portal</T></Label>
              <FormSelect
                id="ats_provider"
                value={currentProvider || ""}
                onValueChange={(value) =>
                  setValue("ats_provider", value as ApplicationFormData["ats_provider"], { shouldDirty: true, shouldValidate: true })
                }
                options={APPLICATION_PROVIDERS}
                placeholder="Which portal did you apply through?"
                allowEmpty
                renderOption={(provider) => <span className="flex items-center gap-2"><AtsProviderIcon provider={provider} className="h-4 w-4 shrink-0" />{provider}</span>}
              />
            </div>
          </div>

          {/* Company tier + Glassdoor rating */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="company_tier"><T>Company Tier</T> <span className="text-muted-foreground text-xs"><T>(optional)</T></span></Label>
              <FormSelect
                id="company_tier"
                value={currentTier || ""}
                onValueChange={(value) =>
                  setValue("company_tier", value as ApplicationFormData["company_tier"], { shouldDirty: true, shouldValidate: true })
                }
                options={COMPANY_TIERS}
                placeholder="Select tier…"
                allowEmpty
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="glassdoor_rating">
                  <T>Glassdoor Rating</T> <span className="text-muted-foreground text-xs"><T>(optional)</T></span>
                </Label>
                {watchedCompany && (
                  <a
                    href={`https://www.glassdoor.com/Search/results.htm?keyword=${encodeURIComponent(watchedCompany)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline ${styles.ratingSearch}`}
                  >
                    <T>Search</T> <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
              </div>
              <Input
                id="glassdoor_rating"
                type="number"
                min="1.0"
                max="5.0"
                step="0.1"
                placeholder="e.g., 3.8"
                value={glassdoorRating ?? ""}
                onChange={(e) => {
                  if (e.target.value === "") { setGlassdoorRating(null); return; }
                  const v = parseFloat(e.target.value);
                  if (!isNaN(v)) setGlassdoorRating(Math.min(5, Math.max(1, Math.round(v * 10) / 10)));
                }}
              />
              <p className="text-[11px] text-muted-foreground"><T>1.0 – 5.0 · your own assessment or from Glassdoor</T></p>
            </div>
          </div>

          {/* Sponsorship */}
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              {...register("requires_sponsorship")}
              className="rounded border-border h-4 w-4"
            />
            <span className="text-sm text-foreground"><T>This role requires visa sponsorship (H-1B / OPT / EAD)</T></span>
          </label>
          </OptionalSection>

          <OptionalSection
            section="details"
            title="Job details"
            summary={[watchedLocation, watchedSalary].filter(Boolean).join(" · ") || (watchedJobUrl ? "Job posting added" : "Location, salary & job posting")}
            expanded={expandedSections.has("details")}
            onToggle={() => toggleSection("details")}
          >

          {/* Job ID & URL */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="job_id"><T>Job ID</T></Label>
              <Input
                id="job_id"
                placeholder="e.g., JOB-12345"
                {...register("job_id")}
                aria-invalid={!!errors.job_id}
              />
              {errors.job_id && <p className="text-sm text-destructive">{errors.job_id.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="job_url"><T>Job URL</T></Label>
              <Input
                id="job_url"
                type="url"
                placeholder="https://..."
                {...register("job_url")}
                className={errors.job_url ? "border-destructive" : ""}
                aria-invalid={!!errors.job_url}
                aria-describedby={errors.job_url ? "job-url-error" : undefined}
              />
              {errors.job_url && (
                <p id="job-url-error" className="text-sm text-destructive">
                  {errors.job_url.message}
                </p>
              )}
            </div>
          </div>

          {/* Salary & Location */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="salary_range"><T>Salary Range</T></Label>
              <Input
                id="salary_range"
                placeholder="e.g., $100k - $150k"
                {...register("salary_range")}
                aria-invalid={!!errors.salary_range}
              />
              {errors.salary_range && <p className="text-sm text-destructive">{errors.salary_range.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="location"><T>Location</T></Label>
              <Input
                id="location"
                placeholder="e.g., Remote, New York, NY"
                {...register("location")}
                aria-invalid={!!errors.location}
              />
              {errors.location && <p className="text-sm text-destructive">{errors.location.message}</p>}
            </div>
          </div>
          </OptionalSection>

          <OptionalSection
            section="context"
            title="Notes & job description"
            summary={[watchedNotes && "Notes added", watchedDescription && "Description added"].filter(Boolean).join(" · ") || "Keep contacts, preparation & the full posting"}
            expanded={expandedSections.has("context")}
            onToggle={() => toggleSection("context")}
          >

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes"><T>Notes</T></Label>
            <Textarea
              id="notes"
              rows={6}
              placeholder="Interview notes, contacts, etc."
              {...register("notes")}
              aria-invalid={!!errors.notes}
              aria-describedby={errors.notes ? "notes-error" : undefined}
            />
            {errors.notes && <p id="notes-error" className="text-sm text-destructive">{errors.notes.message}</p>}
          </div>

          {/* Job Description */}
          <div className="space-y-2">
            <Label htmlFor="job_description">
              <T>Job Description</T>
              <span className={`ml-1.5 text-xs text-[#55433d]/50 font-normal ${styles.helperText}`}>
                <T>(paste the full JD — powers ATS scan &amp; NESTAi tailoring)</T>
              </span>
            </Label>
            <Textarea
              id="job_description"
              placeholder="Paste the full job description here…"
              rows={6}
              {...register("job_description")}
              className={errors.job_description ? "border-destructive" : ""}
              aria-invalid={!!errors.job_description}
              aria-describedby={errors.job_description ? "job-description-error" : undefined}
            />
            {errors.job_description && (
              <p id="job-description-error" className="text-sm text-destructive">
                {errors.job_description.message}
              </p>
            )}
          </div>
          </OptionalSection>

          <OptionalSection
            section="documents"
            title="Application documents"
            summary={[
              (resumeUpload || existingResume || (!isNewApp && application?.resume_path)) && "Resume attached",
              (coverLetterUpload || existingCoverLetter || (!isNewApp && application?.cover_letter_path)) && "Cover letter attached",
            ].filter(Boolean).join(" · ") || "Attach the resume & cover letter used for this role"}
            expanded={expandedSections.has("documents")}
            onToggle={() => toggleSection("documents")}
          >

          {/* File Uploads */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label><T>Resume (PDF or DOCX)</T></Label>
              <div className="flex items-center gap-2">
                <label className="min-w-0 flex-1 cursor-pointer">
                  <div className="application-upload-zone flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-[#dbc1b9]/50 rounded-lg hover:border-[#99462a]/40 hover:bg-[#99462a]/5 transition-colors">
                    {resumeUploading ? (
                      <>
                        <Loader2 className="h-4 w-4 text-[#99462a] animate-spin" />
                        <span className="text-sm text-[#55433d]/70"><T>Uploading…</T></span>
                      </>
                    ) : resumeUpload ? (
                      <>
                        <FileText className="h-4 w-4 text-[#55433d]/60" />
                        <span className="text-sm truncate">{resumeUpload.file.name}</span>
                      </>
                    ) : existingResume ? (
                      <>
                        <FileText className="h-4 w-4 text-[#55433d]/60" />
                        <span className="text-sm truncate">{existingResume.original_name ?? "resume"} <T>· click to replace</T></span>
                      </>
                    ) : (!isNewApp && application?.resume_path) ? (
                      <>
                        <FileText className="h-4 w-4 text-[#55433d]/60" />
                        <span className="text-sm truncate">{application.resume_path.split("/").pop() ?? "resume"} <T>· click to replace</T></span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4 text-[#55433d]/50" />
                        <span className="text-sm text-[#55433d]/50"><T>Choose file</T></span>
                      </>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    aria-label="Upload resume"
                    disabled={resumeUploading}
                    onChange={(e) => handleFileChange(e, "resume")}
                  />
                </label>
                {resumeUpload && !resumeUploading && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeFile("resume")}
                    aria-label="Remove uploaded resume"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label><T>Cover Letter (PDF or DOCX)</T></Label>
              <div className="flex items-center gap-2">
                <label className="min-w-0 flex-1 cursor-pointer">
                  <div className="application-upload-zone flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-[#dbc1b9]/50 rounded-lg hover:border-[#99462a]/40 hover:bg-[#99462a]/5 transition-colors">
                    {coverLetterUploading ? (
                      <>
                        <Loader2 className="h-4 w-4 text-[#99462a] animate-spin" />
                        <span className="text-sm text-[#55433d]/70"><T>Uploading…</T></span>
                      </>
                    ) : coverLetterUpload ? (
                      <>
                        <FileText className="h-4 w-4 text-[#55433d]/60" />
                        <span className="text-sm truncate">{coverLetterUpload.file.name}</span>
                      </>
                    ) : existingCoverLetter ? (
                      <>
                        <FileText className="h-4 w-4 text-[#55433d]/60" />
                        <span className="text-sm truncate">{existingCoverLetter.original_name ?? "cover_letter"} <T>· click to replace</T></span>
                      </>
                    ) : (!isNewApp && application?.cover_letter_path) ? (
                      <>
                        <FileText className="h-4 w-4 text-[#55433d]/60" />
                        <span className="text-sm truncate">{application.cover_letter_path.split("/").pop() ?? "cover_letter"} <T>· click to replace</T></span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4 text-[#55433d]/50" />
                        <span className="text-sm text-[#55433d]/50"><T>Choose file</T></span>
                      </>
                    )}
                  </div>
                  <input
                    type="file"
                    accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    className="sr-only"
                    aria-label="Upload cover letter"
                    disabled={coverLetterUploading}
                    onChange={(e) => handleFileChange(e, "coverLetter")}
                  />
                </label>
                {coverLetterUpload && !coverLetterUploading && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeFile("coverLetter")}
                    aria-label="Remove uploaded cover letter"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>
          </OptionalSection>

          {/* Actions */}
          <div className={`flex justify-end gap-3 pt-4 ${styles.actions}`}>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
            >
              <T>Cancel</T>
            </Button>
            <Button type="submit" disabled={isSubmitting || resumeUploading || coverLetterUploading}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isSubmitting
                ? (isEditing ? "Saving…" : "Creating…")
                : (resumeUploading || coverLetterUploading)
                  ? "Uploading file…"
                  : isEditing ? "Save Changes" : "Create Application"}
            </Button>
          </div>

        </form>

      {/* ── JD Parser modal ────────────────────────────────────────────── */}
      {parseModalOpen && (
        <div
          className="application-import-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={() => setParseModalOpen(false)}
        >
          <div
            className="application-import-dialog bg-[#faf9f7] dark:bg-[#0a0a0a] rounded-2xl border shadow-2xl w-full max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#99462a]" />
                <span className="font-semibold text-sm"><T>Import from job posting</T></span>
              </div>
              <button
                type="button"
                onClick={() => setParseModalOpen(false)}
                className="h-7 w-7 flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted transition-colors"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Tab selector */}
              <div className="flex rounded-lg border overflow-hidden">
                <button
                  type="button"
                  onClick={() => { setParseTab("url"); setParseError(null); }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold transition-colors ${parseTab === "url" ? "bg-[#99462a] text-white" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <Link className="h-3.5 w-3.5" /> URL
                </button>
                <button
                  type="button"
                  onClick={() => { setParseTab("text"); setParseError(null); }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold transition-colors ${parseTab === "text" ? "bg-[#99462a] text-white" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <AlignLeft className="h-3.5 w-3.5" /> <T>Paste text</T>
                </button>
              </div>

              {parseTab === "url" ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground"><T>Job posting URL</T></label>
                  <input
                    type="url"
                    autoComplete="off"
                    value={parseUrl}
                    onChange={(e) => setParseUrl(e.target.value)}
                    placeholder="https://example.com/jobs/senior-engineer"
                    className="w-full rounded-lg border border-[#dbc1b9]/50 bg-[#f4f3f1] px-3 py-2.5 text-[16px] sm:text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-[#99462a]/40"
                  />
                  <p className="text-[11px] text-muted-foreground"><T>Works for most public job pages. LinkedIn and Indeed may block auto-fetch — use Paste text instead.</T></p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground"><T>Job description text</T></label>
                  <textarea
                    value={parseText}
                    autoComplete="off"
                    onChange={(e) => setParseText(e.target.value)}
                    placeholder="Paste the full job posting here…"
                    rows={8}
                    className="w-full rounded-lg border border-[#dbc1b9]/50 bg-[#f4f3f1] px-3 py-2.5 text-[16px] sm:text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-[#99462a]/40 resize-none"
                  />
                </div>
              )}

              {parseError && (
                <p className="text-xs text-destructive bg-destructive/8 border border-destructive/20 rounded-lg px-3 py-2">
                  {parseError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" size="sm" onClick={() => setParseModalOpen(false)}>
                  <T>Cancel</T>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={parsing || (parseTab === "url" ? !parseUrl.trim() : parseText.trim().length < 50)}
                  onClick={handleParse}
                >
                  {parsing ? <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /><T>Extracting…</T></> : <><Sparkles className="mr-1.5 h-3.5 w-3.5" /><T>Import fields</T></>}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
