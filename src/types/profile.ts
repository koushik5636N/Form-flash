export type DocumentKind = "resume" | "coverLetter";

export interface StoredDocumentMeta {
  id: string;
  kind: DocumentKind;
  roleLabel: string;
  fileName: string;
  sizeBytes: number;
  driveLink?: string;
  updatedAt: string;
}

export interface CustomField {
  label: string;
  keywords: string[];
  value: string;
}

export interface CoreProfileFields {
  fullName: string;
  phone: string;
  primaryEmail: string;
  collegeEmail: string;
  regNumber: string;
  resumeLink: string;
  githubLink: string;
  linkedinLink: string;
}

export interface OptionalProfileFields {
  portfolioLink: string;
  collegeName: string;
  branch: string;
  cgpa: string;
}

export interface UserProfile extends CoreProfileFields, OptionalProfileFields {
  customFields: CustomField[];
  documents?: StoredDocumentMeta[];
}

export type StandardFieldKey = keyof (CoreProfileFields & OptionalProfileFields);

export interface FieldMetadata {
  key: StandardFieldKey;
  label: string;
  placeholder: string;
  inputType: "text" | "tel" | "email" | "url";
  group: "core" | "optional";
}

export const CORE_FIELD_META: FieldMetadata[] = [
  {
    key: "fullName",
    label: "Full Name",
    placeholder: "First Last",
    inputType: "text",
    group: "core",
  },
  {
    key: "phone",
    label: "Phone Number",
    placeholder: "10-digit mobile number",
    inputType: "tel",
    group: "core",
  },
  {
    key: "primaryEmail",
    label: "Primary / Official Email",
    placeholder: "name@gmail.com",
    inputType: "email",
    group: "core",
  },
  {
    key: "collegeEmail",
    label: "College Email",
    placeholder: "regno@college.edu",
    inputType: "email",
    group: "core",
  },
  {
    key: "regNumber",
    label: "Registration Number",
    placeholder: "University / Roll / USN ID",
    inputType: "text",
    group: "core",
  },
  {
    key: "resumeLink",
    label: "Resume Link",
    placeholder: "Google Drive / PDF URL",
    inputType: "url",
    group: "core",
  },
  {
    key: "githubLink",
    label: "GitHub Link",
    placeholder: "https://github.com/username",
    inputType: "url",
    group: "core",
  },
  {
    key: "linkedinLink",
    label: "LinkedIn Link",
    placeholder: "https://linkedin.com/in/username",
    inputType: "url",
    group: "core",
  },
];

export const OPTIONAL_FIELD_META: FieldMetadata[] = [
  {
    key: "portfolioLink",
    label: "Portfolio / Website",
    placeholder: "https://yourportfolio.dev",
    inputType: "url",
    group: "optional",
  },
  {
    key: "collegeName",
    label: "College / University Name",
    placeholder: "Institution name",
    inputType: "text",
    group: "optional",
  },
  {
    key: "branch",
    label: "Department / Branch",
    placeholder: "CSE / ECE / IT",
    inputType: "text",
    group: "optional",
  },
  {
    key: "cgpa",
    label: "CGPA / Percentage",
    placeholder: "8.5",
    inputType: "text",
    group: "optional",
  },
];

export const ALL_STANDARD_FIELD_META: FieldMetadata[] = [
  ...CORE_FIELD_META,
  ...OPTIONAL_FIELD_META,
];

export const EMPTY_PROFILE: UserProfile = {
  fullName: "",
  phone: "",
  primaryEmail: "",
  collegeEmail: "",
  regNumber: "",
  resumeLink: "",
  githubLink: "",
  linkedinLink: "",
  portfolioLink: "",
  collegeName: "",
  branch: "",
  cgpa: "",
  customFields: [],
  documents: [],
};
