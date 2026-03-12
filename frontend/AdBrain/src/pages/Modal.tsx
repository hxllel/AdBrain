// Modal.jsx
import "./Modal.css";

interface ModalProps {
    open: boolean;
    onClose: () => void;
    children: React.ReactNode;
}

export default function Modal({ open, onClose, children }: ModalProps) {
    if (!open) return null;
    return (
        <div className="modal-overlay">
            <div className="modal-box">
                <button className="modal-close" onClick={onClose}>✖</button>
                {children}
            </div>
        </div>
    );
}
