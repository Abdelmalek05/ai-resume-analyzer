import {type FormEvent, useState} from 'react'
import Navbar from "~/components/Navbar";
import FileUploader from "~/components/FileUploader";
import {usePuterStore} from "~/lib/puter";
import {useNavigate} from "react-router";
import {convertPdfToImage, extractPdfText} from "~/lib/pdf2img";
import {generateUUID, getErrorMessage} from "~/lib/utils";
import {parseFeedbackResponse, extractFeedbackText} from "~/lib/feedback";
import {prepareInstructions} from "../../constants";

const Upload = () => {
    const { fs, ai, kv } = usePuterStore();
    const navigate = useNavigate();
    const [isProcessing, setIsProcessing] = useState(false);
    const [statusText, setStatusText] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [file, setFile] = useState<File | null>(null);

    const handleFileSelect = (file: File | null) => {
        setFile(file)
    }

    const fail = (message: string) => {
        setError(message);
        setIsProcessing(false);
        setStatusText('');
    };

    const resetAfterError = () => {
        setError(null);
        setIsProcessing(false);
        setStatusText('');
    };

    const handleAnalyze = async ({ companyName, jobTitle, jobDescription, file }: { companyName: string, jobTitle: string, jobDescription: string, file: File  }) => {
        setError(null);
        setIsProcessing(true);

        // Hoisted so the catch below can clean up whatever made it into storage
        // before the failure — otherwise a mid-flow error orphans the uploads.
        let uploadedFile: FSItem | undefined;
        let uploadedImage: FSItem | undefined;

        const cleanupUploads = async () => {
            try { if (uploadedFile) await fs.delete(uploadedFile.path); } catch {}
            try { if (uploadedImage) await fs.delete(uploadedImage.path); } catch {}
        };

        try {
            setStatusText('Uploading the file...');
            uploadedFile = await fs.upload([file]);
            if(!uploadedFile) return fail('Failed to upload your resume. Check your connection and try again.');

            setStatusText('Converting to image...');
            const imageFile = await convertPdfToImage(file);
            if(!imageFile.file) {
                await cleanupUploads();
                return fail(`Could not render your PDF${imageFile.error ? ` (${imageFile.error})` : ''}. Make sure the file isn't corrupt or password-protected.`);
            }

            setStatusText('Uploading the image...');
            uploadedImage = await fs.upload([imageFile.file]);
            if(!uploadedImage) {
                await cleanupUploads();
                return fail('Failed to upload the resume preview image. Try again.');
            }

            const resumePath = uploadedFile.path;

            // Attach the PDF: the model reads the real document, so layout, spacing
            // and visual hierarchy are all genuinely assessable. Extracted text is a
            // degraded fallback — it loses columns and alignment, which makes
            // formatting feedback unreliable — used only if the attachment fails.
            // It has failed before: `claude-sonnet-4` serves plain text but rejects
            // attachments with `upstream_provider_unavailable`.
            const requestFeedback = async (strict: boolean) => {
                try {
                    return await ai.feedback(
                        prepareInstructions({ jobTitle, jobDescription, strict }),
                        resumePath
                    );
                } catch (err) {
                    console.warn('[analyze] PDF attachment rejected, falling back to extracted text', err);
                    setStatusText('Retrying without the attachment...');
                    const extracted = await extractPdfText(file);
                    // Nothing to fall back to (scanned PDF): surface the original error.
                    if (extracted.text.trim().length < 100) throw err;
                    return await ai.feedback(
                        prepareInstructions({ jobTitle, jobDescription, resumeText: extracted.text, strict })
                    );
                }
            };

            setStatusText('Analyzing your resume...');

            let response = await requestFeedback(false);

            if (!response) {
                await cleanupUploads();
                return fail('The AI analyzer did not respond. Try again in a moment.');
            }

            let feedback = parseFeedbackResponse(extractFeedbackText(response));

            if (!feedback) {
                setStatusText('Retrying with stricter format...');
                response = await requestFeedback(true);
                if (response) {
                    feedback = parseFeedbackResponse(extractFeedbackText(response));
                }
            }

            if (!feedback) {
                await cleanupUploads();
                return fail('The AI returned a response we could not parse, even after a retry. Please try again — sometimes a fresh attempt produces cleaner output.');
            }

            const uuid = generateUUID();
            const data = {
                id: uuid,
                resumePath: uploadedFile.path,
                imagePath: uploadedImage.path,
                companyName, jobTitle, jobDescription,
                feedback,
            };
            await kv.set(`resume:${uuid}`, JSON.stringify(data));

            setStatusText('Analysis complete, redirecting...');
            navigate(`/resume/${uuid}`);
        } catch (err) {
            console.error('[analyze] failed', err);
            await cleanupUploads();
            return fail(getErrorMessage(err, 'Something went wrong while analyzing your resume. Please try again.'));
        }
    }

    const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = e.currentTarget.closest('form');
        if(!form) return;
        const formData = new FormData(form);

        const companyName = formData.get('company-name') as string;
        const jobTitle = formData.get('job-title') as string;
        const jobDescription = formData.get('job-description') as string;

        if(!file) return;

        // Safety net: nothing may escape as an unhandled rejection and leave the
        // UI stuck on a status message with no way to recover.
        handleAnalyze({ companyName, jobTitle, jobDescription, file }).catch((err) => {
            console.error('[analyze] unhandled', err);
            fail(getErrorMessage(err, 'Something went wrong while analyzing your resume. Please try again.'));
        });
    }

    return (
        <main className="bg-[url('/images/bg-main.svg')] bg-cover">
            <Navbar />

            <section className="main-section">
                <div className="page-heading py-16">
                    <h1>Smart feedback for your dream job</h1>

                    {isProcessing ? (
                        <>
                            <h2>{statusText}</h2>
                            <img src="/images/resume-scan.gif" className="w-full" />
                        </>
                    ) : (
                        <h2>Drop your resume for an ATS score and improvement tips</h2>
                    )}

                    {error && !isProcessing && (
                        <div className="mt-8 max-w-xl mx-auto bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start justify-between gap-3">
                            <div>
                                <p className="font-semibold text-red-800">Something went wrong</p>
                                <p className="text-red-700 text-sm mt-1">{error}</p>
                            </div>
                            <button
                                type="button"
                                onClick={resetAfterError}
                                className="text-red-700 hover:text-red-900 text-sm font-medium cursor-pointer whitespace-nowrap"
                            >
                                Dismiss
                            </button>
                        </div>
                    )}

                    {!isProcessing && (
                        <form id="upload-form" onSubmit={handleSubmit} className="flex flex-col gap-4 mt-8">
                            <div className="form-div">
                                <label htmlFor="company-name">Company Name</label>
                                <input type="text" name="company-name" placeholder="Company Name" id="company-name" />
                            </div>
                            <div className="form-div">
                                <label htmlFor="job-title">Job Title</label>
                                <input type="text" name="job-title" placeholder="Job Title" id="job-title" />
                            </div>
                            <div className="form-div">
                                <label htmlFor="job-description">Job Description</label>
                                <textarea rows={5} name="job-description" placeholder="Job Description" id="job-description" />
                            </div>

                            <div className="form-div">
                                <label htmlFor="uploader">Upload Resume</label>
                                <FileUploader onFileSelect={handleFileSelect} />
                            </div>

                            <button className="primary-button" type="submit">
                                Analyze Resume
                            </button>
                        </form>
                    )}
                </div>
            </section>
        </main>
    )
}
export default Upload
