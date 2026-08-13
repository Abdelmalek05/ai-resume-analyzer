import {Link} from "react-router";
import ScoreCircle from "~/components/ScoreCircle";
import {useEffect, useState} from "react";
import {usePuterStore} from "~/lib/puter";

interface ResumeCardProps {
    resume: Resume;
    onDelete?: (id: string) => void;
    isDeleting?: boolean;
}

const ResumeCard = ({ resume: { id, companyName, jobTitle, feedback, imagePath }, onDelete, isDeleting }: ResumeCardProps) => {
    const { fs } = usePuterStore();
    const [resumeUrl, setResumeUrl] = useState('');

    const overallScore =
        typeof feedback === "object" && feedback !== null && typeof feedback.overallScore === "number"
            ? feedback.overallScore
            : 0;

    useEffect(() => {
        let createdUrl: string | null = null;
        let cancelled = false;

        const loadResume = async () => {
            const blob = await fs.read(imagePath);
            if (!blob || cancelled) return;
            createdUrl = URL.createObjectURL(blob);
            setResumeUrl(createdUrl);
        }

        loadResume();

        return () => {
            cancelled = true;
            if (createdUrl) URL.revokeObjectURL(createdUrl);
        };
    }, [imagePath]);

    // The button is a sibling of the Link, not a child, so there is no
    // navigation to suppress here.
    const handleDeleteClick = () => {
        onDelete?.(id);
    };

    return (
        // The card is a plain container: nesting a <button> inside an <a> is
        // invalid HTML and makes keyboard/screen-reader behaviour unpredictable,
        // so the Link wraps only the content and the delete button sits beside it.
        <div className="resume-card animate-in fade-in duration-1000 relative">
            <Link to={`/resume/${id}`} className="flex flex-col gap-8 flex-1">
                <div className="resume-card-header">
                    <div className="flex flex-col gap-2">
                        {companyName && <h2 className="!text-black font-bold break-words">{companyName}</h2>}
                        {jobTitle && <h3 className="text-lg break-words text-gray-500">{jobTitle}</h3>}
                        {!companyName && !jobTitle && <h2 className="!text-black font-bold">Resume</h2>}
                    </div>
                    <div className="flex-shrink-0">
                        <ScoreCircle score={overallScore} />
                    </div>
                </div>
                {resumeUrl && (
                    <div className="gradient-border animate-in fade-in duration-1000">
                        <div className="w-full h-full">
                            <img
                                src={resumeUrl}
                                alt="resume"
                                className="w-full h-[350px] max-sm:h-[200px] object-cover object-top"
                            />
                        </div>
                    </div>
                )}
            </Link>
            {onDelete && (
                <button
                    type="button"
                    onClick={handleDeleteClick}
                    disabled={isDeleting}
                    aria-label={`Delete ${companyName || jobTitle || 'resume'}`}
                    title="Delete resume"
                    // Bottom-right, clear of the ScoreCircle in the header, and 44px
                    // square to meet the minimum touch target for a destructive action.
                    className="absolute bottom-3 right-3 z-10 w-11 h-11 flex items-center justify-center rounded-full bg-white/95 backdrop-blur-sm text-gray-500 hover:bg-red-50 hover:text-red-600 shadow-md border border-gray-200 hover:border-red-300 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-5 h-5"
                        aria-hidden="true"
                    >
                        <path d="M3 6h18" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                        <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                    </svg>
                </button>
            )}
        </div>
    )
}
export default ResumeCard