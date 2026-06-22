import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import { useDropzone } from "react-dropzone";
import Modal from "./Modal";
import "./Productos.css";

interface Producto {
    id: string;
    nombre: string;
    precio: number;
    descripcion: string;
    imagenes?: string[]; // Añadimos campo para imágenes
}

interface Procesado{
    palabra: string;
    score : number;
}

interface ImageFile extends File {
    preview?: string;
}

interface ImagenCoincidencia {
    id: string;
    nombre: string;
    coincidencias: string[];
    foto: string; // base64
}

export default function Productos() {
    const API = "http://localhost:3000";
    const [productos, setProductos] = useState<Producto[]>([]);
    const { id } = useParams();
    const [AddProduct, setAddProduct] = useState(false);
    const [Words, setWords] = useState(false);
    const [procesados, setProcesados] = useState<Procesado[]>([]);
    const [frasesGeneradas, setFrasesGeneradas] = useState<string[]>([]);
    const [imagenGenerada, setImagenGenerada] = useState<string | null>(null);
    // Estados para el modal de opciones de procesamiento
    const [procesarModalOpen, setProcesarModalOpen] = useState(false);
    const [procesarTargetId, setProcesarTargetId] = useState<string | null>(null);
    const [incluyeDireccion, setIncluyeDireccion] = useState(false);
    const [incluyeTelefono, setIncluyeTelefono] = useState(false);
    const [ideaDiseno, setIdeaDiseno] = useState("");
    // Estados para el formulario
    const [nombre, setNombre] = useState("");
    const [precio, setPrecio] = useState("");
    const [descripcion, setDescripcion] = useState("");
    const [imagenesCoincidentes, setImagenesCoincidentes] = useState<ImagenCoincidencia[]>([]);
    // Estados para imágenes
    const [imagenes, setImagenes] = useState<ImageFile[]>([]);
    const [previews, setPreviews] = useState<string[]>([]);
    const [subiendo, setSubiendo] = useState(false);
    // Estados para edición
    const [editandoId, setEditandoId] = useState<string | null>(null);
    const [nombreEditar, setNombreEditar] = useState("");
    const [precioEditar, setPrecioEditar] = useState("");
    const [descripcionEditar, setDescripcionEditar] = useState("");
    const [imagenesEditar, setImagenesEditar] = useState<ImageFile[]>([]);
    const [previewsEditar, setPreviewsEditar] = useState<string[]>([]);

    useEffect(() => {
        cargarProductos();
    }, [id]);

    const cargarProductos = async () => {
        try {
            const res = await fetch(`${API}/Productos/${id}`, { credentials: "include" });
            const data = await res.json();
            setProductos(data.productos);
        } catch (error) {
            console.error("Error al cargar productos:", error);
            alert("Error al cargar productos");
        }
    };

    // Configuración de dropzone para crear
    const onDrop = useCallback((archivosAceptados: File[]) => {
        const imagenesValidas = archivosAceptados.filter(file => 
            file.type.startsWith('image/')
        );

        const nuevasPreviews = imagenesValidas.map(file => URL.createObjectURL(file));
        
        setImagenes(prev => [...prev, ...imagenesValidas]);
        setPreviews(prev => [...prev, ...nuevasPreviews]);
    }, []);

    // Configuración de dropzone para editar
    const onDropEditar = useCallback((archivosAceptados: File[]) => {
        const imagenesValidas = archivosAceptados.filter(file => 
            file.type.startsWith('image/')
        );

        const nuevasPreviews = imagenesValidas.map(file => URL.createObjectURL(file));
        
        setImagenesEditar(prev => [...prev, ...imagenesValidas]);
        setPreviewsEditar(prev => [...prev, ...nuevasPreviews]);
    }, []);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept: {
            'image/*': ['.jpeg', '.jpg', '.png', '.gif', '.webp']
        },
        multiple: true,
        maxSize: 10 * 1024 * 1024
    });

    const { getRootProps: getRootPropsEditar, getInputProps: getInputPropsEditar, isDragActive: isDragActiveEditar } = useDropzone({
        onDrop: onDropEditar,
        accept: {
            'image/*': ['.jpeg', '.jpg', '.png', '.gif', '.webp']
        },
        multiple: true,
        maxSize: 10 * 1024 * 1024
    });

    const eliminarImagen = (index: number) => {
        URL.revokeObjectURL(previews[index]);
        setImagenes(prev => prev.filter((_, i) => i !== index));
        setPreviews(prev => prev.filter((_, i) => i !== index));
    };

    const eliminarImagenEditar = (index: number) => {
        URL.revokeObjectURL(previewsEditar[index]);
        setImagenesEditar(prev => prev.filter((_, i) => i !== index));
        setPreviewsEditar(prev => prev.filter((_, i) => i !== index));
    };

    const limpiarFormulario = () => {
        setNombre("");
        setPrecio("");
        setDescripcion("");
        previews.forEach(preview => URL.revokeObjectURL(preview));
        setImagenes([]);
        setPreviews([]);
    };

    const limpiarFormularioEditar = () => {
        previewsEditar.forEach(preview => URL.revokeObjectURL(preview));
        setEditandoId(null);
        setNombreEditar("");
        setPrecioEditar("");
        setDescripcionEditar("");
        setImagenesEditar([]);
        setPreviewsEditar([]);
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setSubiendo(true);

        try {
            const formData = new FormData();
            formData.append("nombre", nombre);
            formData.append("precio", precio);
            formData.append("descripcion", descripcion);

            imagenes.forEach((imagen) => {
                formData.append("imagenes", imagen);
            });

            const response = await fetch(
                `${API}/RegistrarProducto/${id}`,
                {
                    method: "POST",
                    credentials: "include",
                    body: formData,
                }
            );

            const data = await response.json();

            if (!data.success) {
                throw new Error("Error al crear el producto");
            }

            setProductos(prev => [...prev, data.producto]);
            limpiarFormulario();
            setAddProduct(false);
        } catch (error) {
            console.error(error);
            alert("Error al crear el producto");
        } finally {
            setSubiendo(false);
        }
    };

    const handleSubmitEditar = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setSubiendo(true);

        try {
            const formData = new FormData();
            formData.append("nombre", nombreEditar);
            formData.append("precio", precioEditar);
            formData.append("descripcion", descripcionEditar);

            imagenesEditar.forEach((imagen) => {
                formData.append("imagenes", imagen);
            });

            console.log("Editing product ID:", editandoId);
            const response = await fetch(
                `${API}/Producto/${editandoId}`,
                {
                    method: "PUT",
                    credentials: "include",
                    body: formData,
                }
            );

            console.log("PUT Response status:", response.status);
            
            if (!response.ok && response.status !== 401 && response.status !== 403 && response.status !== 404 && response.status !== 500) {
                throw new Error(`HTTP Error: ${response.status}`);
            }

            const data = await response.json();
            console.log("PUT Response data:", data);

            if (!data.success) {
                throw new Error(data.error || "Error al actualizar el producto");
            }

            setProductos(prev => prev.map(p => 
                p.id === editandoId 
                    ? { ...p, nombre: nombreEditar, precio: parseFloat(precioEditar), descripcion: descripcionEditar }
                    : p
            ));
            
            limpiarFormularioEditar();
            alert("Producto actualizado exitosamente");
        } catch (error) {
            console.error("Error al actualizar:", error);
            alert(`Error al actualizar: ${error instanceof Error ? error.message : String(error)}`);
        } finally {
            setSubiendo(false);
        }
    };

    const handleEliminarProducto = async (productoId: string) => {
        if (!window.confirm("¿Estás seguro de que deseas eliminar este producto?")) {
            return;
        }

        try {
            const res = await fetch(`${API}/Producto/${productoId}`, {
                method: "DELETE",
                credentials: "include"
            });

            console.log("DELETE Response status:", res.status);
            
            if (!res.ok && res.status !== 401 && res.status !== 403 && res.status !== 404 && res.status !== 500) {
                throw new Error(`HTTP Error: ${res.status}`);
            }

            const data = await res.json();
            console.log("DELETE Response data:", data);

            if (data.success) {
                setProductos(productos.filter(p => p.id !== productoId));
                alert("Producto eliminado exitosamente");
            } else {
                alert(data.error || "Error al eliminar producto");
            }
        } catch (error) {
            console.error("Error al eliminar producto:", error);
            alert(`Error al eliminar: ${error instanceof Error ? error.message : String(error)}`);
        }
    };

    const handleEditarClick = (producto: Producto) => {
        setEditandoId(producto.id);
        setNombreEditar(producto.nombre);
        setPrecioEditar(producto.precio.toString());
        setDescripcionEditar(producto.descripcion);
        setImagenesEditar([]);
        setPreviewsEditar([]);
    };

    const handleCloseModal = () => {
        limpiarFormulario();
        setAddProduct(false);
    };

    const handleProcesarProducto = async (productoId: string) => {
        // Abrir modal con opciones antes de procesar
        setImagenGenerada(null);
        setImagenesCoincidentes([]);
        setProcesarTargetId(productoId);
        setIncluyeDireccion(false);
        setIncluyeTelefono(false);
        setIdeaDiseno("");
        setProcesarModalOpen(true);
    };

    const submitProcesarOptions = async () => {
        setProcesarModalOpen(false);
        if (!procesarTargetId) return;
        setImagenGenerada(null);
        setImagenesCoincidentes([]);
        try {
            const response = await fetch(`${API}/Procesar/${procesarTargetId}`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    include_address: incluyeDireccion,
                    include_phone: incluyeTelefono,
                    design_idea: ideaDiseno,
                }),
            });

            const data = await response.json();

            if (data.success) {
                setWords(true);
                const palabrasProcesadas: Procesado[] = data.resultado.keywords.map(
                    (item: [string, number]) => ({
                        palabra: item[0],
                        score: item[1],
                    })
                );
                setProcesados(palabrasProcesadas);
                setFrasesGeneradas(data.resultado.frases ?? []);
                setImagenesCoincidentes(data.imagenes_coincidencias ?? []);
                setImagenGenerada(data.imagen_generada ?? null);
            } else {
                throw new Error("Error al procesar el producto" + (data.error ? `: ${data.error}` : ""));
            }
        } catch (error) {
            console.error(error);
            alert("Error al procesar el producto" + (error instanceof Error ? `: ${error.message}` : ""));
        } finally {
            setProcesarTargetId(null);
            setIncluyeDireccion(false);
            setIncluyeTelefono(false);
            setIdeaDiseno("");
        }
    };
 
    return (
        <>
            <div className="main-page-container">
                <div className="login-container">
                <div className="login-header">
                    <h1 className="title">Productos</h1>
                    <p className="subtitle">Gestiona tus productos y sus características</p>
                </div>

                <div className="card">
                    <div style={{ marginBottom: "1.5rem" }}>
                        <button onClick={() => setAddProduct(true)} className="btn-link">
                            + Agregar Producto
                        </button>
                    </div>

                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                            <tr style={{ borderBottom: "2px solid var(--border)" }}>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Nombre</th>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Precio</th>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Descripción</th>
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Acciones</th>
                            </tr>
                        </thead>
                        <tbody>
                            {productos.length > 0 ? (
                                productos.map((producto) => (
                                    <tr key={producto.id} style={{ borderBottom: "1px solid var(--border)" }}>
                                        <td style={{ padding: "1rem" }}>{producto.nombre}</td>
                                        <td style={{ padding: "1rem" }}>${producto.precio?.toFixed(2)}</td>
                                        <td style={{ padding: "1rem" }}>{producto.descripcion}</td>
                                        <td style={{ padding: "1rem" }}>
                                            <button 
                                                onClick={() => handleEditarClick(producto)}
                                                style={{ padding: "0.5rem 1rem", background: "var(--primary)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "0.5rem" }}>
                                                Editar
                                            </button>
                                            <button 
                                                onClick={() => handleEliminarProducto(producto.id)}
                                                style={{ padding: "0.5rem 1rem", background: "var(--danger)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "0.5rem" }}>
                                                Borrar
                                            </button>
                                            <button onClick={()=>handleProcesarProducto(producto.id)} style={{ padding: "0.5rem 1rem", background: "var(--primary)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>Procesar</button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={4} style={{ padding: "1rem", textAlign: "center", color: "var(--muted)" }}>No hay productos registrados</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>

            <Modal open={AddProduct} onClose={handleCloseModal}>
                <div style={{ maxWidth: "600px" }}>
                    <h2 style={{ fontSize: "1.5rem", fontWeight: "800", marginBottom: "1.5rem", color: "#0f172a", marginTop: "0" }}>
                        + Agregar Producto
                    </h2>
                    
                    <form onSubmit={handleSubmit}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                            <div>
                                <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600", fontSize: "0.95rem", color: "#0f172a" }}>Nombre del producto:</label>
                                <input
                                    type="text"
                                    value={nombre}
                                    onChange={(e) => setNombre(e.target.value)}
                                    style={{
                                        width: "100%",
                                        padding: "0.75rem",
                                        border: "1px solid var(--border)",
                                        borderRadius: "8px",
                                        fontSize: "0.95rem",
                                        boxSizing: "border-box",
                                    }}
                                    placeholder="Ej: Laptop Dell"
                                    required
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600", fontSize: "0.95rem", color: "#0f172a" }}>Precio ($):</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={precio}
                                    onChange={(e) => setPrecio(e.target.value)}
                                    style={{
                                        width: "100%",
                                        padding: "0.75rem",
                                        border: "1px solid var(--border)",
                                        borderRadius: "8px",
                                        fontSize: "0.95rem",
                                        boxSizing: "border-box",
                                    }}
                                    placeholder="0.00"
                                    required
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600", fontSize: "0.95rem", color: "#0f172a" }}>Descripción:</label>
                                <textarea
                                    value={descripcion}
                                    onChange={(e) => setDescripcion(e.target.value)}
                                    style={{
                                        width: "100%",
                                        padding: "0.75rem",
                                        border: "1px solid var(--border)",
                                        borderRadius: "8px",
                                        fontSize: "0.95rem",
                                        boxSizing: "border-box",
                                        fontFamily: "inherit",
                                    }}
                                    rows={3}
                                    placeholder="Describe tu producto de manera clara y detallada"
                                    required
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600", fontSize: "0.95rem", color: "#0f172a" }}>Imágenes del producto:</label>
                                <div
                                    {...getRootProps()}
                                    style={{
                                        border: isDragActive ? "2px solid var(--primary)" : "2px dashed var(--border)",
                                        borderRadius: "8px",
                                        padding: "2rem",
                                        textAlign: "center",
                                        cursor: "pointer",
                                        transition: "all 0.3s ease",
                                        backgroundColor: isDragActive ? "rgba(37, 99, 235, 0.05)" : "transparent",
                                    }}
                                >
                                    <input {...getInputProps()} />
                                    {isDragActive ? (
                                        <div>
                                            <p style={{ margin: "0", color: "var(--primary)", fontWeight: "600" }}>📎 Suelta las imágenes aquí</p>
                                        </div>
                                    ) : (
                                        <div>
                                            <p style={{ margin: "0 0 0.5rem 0", color: "#0f172a", fontWeight: "600" }}>📷 Arrastra imágenes o haz clic para seleccionar</p>
                                            <p style={{ margin: "0", fontSize: "0.85rem", color: "var(--muted)" }}>
                                                Formatos: JPG, PNG, GIF, WEBP (Máx. 10MB por imagen)
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {previews.length > 0 && (
                                <div>
                                    <h3 style={{ fontSize: "0.95rem", fontWeight: "600", marginBottom: "1rem", color: "#0f172a" }}>
                                        Imágenes seleccionadas ({previews.length})
                                    </h3>
                                    <div style={{
                                        display: "grid",
                                        gridTemplateColumns: previews.length === 1 ? "1fr" : previews.length === 2 ? "1fr 1fr" : "repeat(2, 1fr)",
                                        gap: "1rem",
                                    }}>
                                        {previews.map((preview, index) => (
                                            <div key={index} style={{
                                                position: "relative",
                                                borderRadius: "8px",
                                                overflow: "hidden",
                                                border: "1px solid var(--border)",
                                                aspectRatio: "1 / 1",
                                                minHeight: "250px",
                                                backgroundColor: "#f5f5f5",
                                            }}>
                                                <img
                                                    src={preview}
                                                    alt={`Preview ${index + 1}`}
                                                    style={{
                                                        width: "100%",
                                                        height: "100%",
                                                        objectFit: "cover",
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => eliminarImagen(index)}
                                                    style={{
                                                        position: "absolute",
                                                        top: "8px",
                                                        right: "8px",
                                                        background: "rgba(239, 68, 68, 0.9)",
                                                        color: "white",
                                                        border: "none",
                                                        borderRadius: "50%",
                                                        width: "28px",
                                                        height: "28px",
                                                        cursor: "pointer",
                                                        fontSize: "1rem",
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        opacity: "1",
                                                        transition: "all 0.2s ease",
                                                    }}
                                                    onMouseEnter={(e) => {
                                                        e.currentTarget.style.opacity = "1";
                                                    }}
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div style={{ display: "flex", gap: "1rem", justifyContent: "flex-end", paddingTop: "1rem", borderTop: "1px solid var(--border)" }}>
                                <button
                                    type="button"
                                    onClick={handleCloseModal}
                                    style={{
                                        padding: "0.75rem 1.5rem",
                                        background: "white",
                                        color: "var(--muted)",
                                        border: "1px solid var(--border)",
                                        borderRadius: "8px",
                                        cursor: "pointer",
                                        fontWeight: "600",
                                        transition: "all 0.2s ease",
                                    }}
                                    disabled={subiendo}
                                    onMouseEnter={(e) => {
                                        if (!subiendo) e.currentTarget.style.backgroundColor = "#f5f5f5";
                                    }}
                                    onMouseLeave={(e) => {
                                        e.currentTarget.style.backgroundColor = "white";
                                    }}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    style={{
                                        padding: "0.75rem 1.5rem",
                                        background: subiendo ? "#ccc" : "var(--primary)",
                                        color: "white",
                                        border: "none",
                                        borderRadius: "8px",
                                        cursor: subiendo ? "not-allowed" : "pointer",
                                        fontWeight: "600",
                                        transition: "all 0.2s ease",
                                    }}
                                    disabled={subiendo}
                                    onMouseEnter={(e) => {
                                        if (!subiendo) e.currentTarget.style.opacity = "0.9";
                                    }}
                                    onMouseLeave={(e) => {
                                        e.currentTarget.style.opacity = "1";
                                    }}
                                >
                                    {subiendo ? '⏳ Guardando...' : '✓ Agregar Producto'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </Modal>

            <Modal open={editandoId !== null} onClose={limpiarFormularioEditar}>
                <div style={{ maxWidth: "600px" }}>
                    <h2 style={{ fontSize: "1.5rem", fontWeight: "800", marginBottom: "1.5rem", color: "#0f172a", marginTop: "0" }}>
                        ✎ Editar Producto
                    </h2>
                    
                    <form onSubmit={handleSubmitEditar}>
                        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                            <div>
                                <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600", fontSize: "0.95rem", color: "#0f172a" }}>Nombre del producto:</label>
                                <input
                                    type="text"
                                    value={nombreEditar}
                                    onChange={(e) => setNombreEditar(e.target.value)}
                                    style={{
                                        width: "100%",
                                        padding: "0.75rem",
                                        border: "1px solid var(--border)",
                                        borderRadius: "8px",
                                        fontSize: "0.95rem",
                                        boxSizing: "border-box",
                                    }}
                                    required
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600", fontSize: "0.95rem", color: "#0f172a" }}>Precio ($):</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={precioEditar}
                                    onChange={(e) => setPrecioEditar(e.target.value)}
                                    style={{
                                        width: "100%",
                                        padding: "0.75rem",
                                        border: "1px solid var(--border)",
                                        borderRadius: "8px",
                                        fontSize: "0.95rem",
                                        boxSizing: "border-box",
                                    }}
                                    required
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600", fontSize: "0.95rem", color: "#0f172a" }}>Descripción:</label>
                                <textarea
                                    value={descripcionEditar}
                                    onChange={(e) => setDescripcionEditar(e.target.value)}
                                    style={{
                                        width: "100%",
                                        padding: "0.75rem",
                                        border: "1px solid var(--border)",
                                        borderRadius: "8px",
                                        fontSize: "0.95rem",
                                        boxSizing: "border-box",
                                        fontFamily: "inherit",
                                    }}
                                    rows={3}
                                    required
                                />
                            </div>

                            <div>
                                <label style={{ display: "block", marginBottom: "0.5rem", fontWeight: "600", fontSize: "0.95rem", color: "#0f172a" }}>Agregar nuevas imágenes (opcional):</label>
                                <div
                                    {...getRootPropsEditar()}
                                    style={{
                                        border: isDragActiveEditar ? "2px solid var(--primary)" : "2px dashed var(--border)",
                                        borderRadius: "8px",
                                        padding: "2rem",
                                        textAlign: "center",
                                        cursor: "pointer",
                                        transition: "all 0.3s ease",
                                        backgroundColor: isDragActiveEditar ? "rgba(37, 99, 235, 0.05)" : "transparent",
                                    }}
                                >
                                    <input {...getInputPropsEditar()} />
                                    {isDragActiveEditar ? (
                                        <div>
                                            <p style={{ margin: "0", color: "var(--primary)", fontWeight: "600" }}>📎 Suelta las imágenes aquí</p>
                                        </div>
                                    ) : (
                                        <div>
                                            <p style={{ margin: "0 0 0.5rem 0", color: "#0f172a", fontWeight: "600" }}>📷 Arrastra imágenes o haz clic para seleccionar</p>
                                            <p style={{ margin: "0", fontSize: "0.85rem", color: "var(--muted)" }}>
                                                Formatos: JPG, PNG, GIF, WEBP (Máx. 10MB por imagen)
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {previewsEditar.length > 0 && (
                                <div>
                                    <h3 style={{ fontSize: "0.95rem", fontWeight: "600", marginBottom: "1rem", color: "#0f172a" }}>
                                        Nuevas imágenes ({previewsEditar.length})
                                    </h3>
                                    <div style={{
                                        display: "grid",
                                        gridTemplateColumns: previewsEditar.length === 1 ? "1fr" : previewsEditar.length === 2 ? "1fr 1fr" : "repeat(2, 1fr)",
                                        gap: "1rem",
                                    }}>
                                        {previewsEditar.map((preview, index) => (
                                            <div key={index} style={{
                                                position: "relative",
                                                borderRadius: "8px",
                                                overflow: "hidden",
                                                border: "1px solid var(--border)",
                                                aspectRatio: "1 / 1",
                                                minHeight: "250px",
                                                backgroundColor: "#f5f5f5",
                                            }}>
                                                <img
                                                    src={preview}
                                                    alt={`Preview ${index + 1}`}
                                                    style={{
                                                        width: "100%",
                                                        height: "100%",
                                                        objectFit: "cover",
                                                    }}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => eliminarImagenEditar(index)}
                                                    style={{
                                                        position: "absolute",
                                                        top: "8px",
                                                        right: "8px",
                                                        background: "rgba(239, 68, 68, 0.9)",
                                                        color: "white",
                                                        border: "none",
                                                        borderRadius: "50%",
                                                        width: "28px",
                                                        height: "28px",
                                                        cursor: "pointer",
                                                        fontSize: "1rem",
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "center",
                                                        opacity: "1",
                                                        transition: "all 0.2s ease",
                                                    }}
                                                    onMouseEnter={(e) => {
                                                        e.currentTarget.style.opacity = "1";
                                                    }}
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div style={{ display: "flex", gap: "1rem", justifyContent: "flex-end", paddingTop: "1rem", borderTop: "1px solid var(--border)" }}>
                                <button
                                    type="button"
                                    onClick={limpiarFormularioEditar}
                                    style={{
                                        padding: "0.75rem 1.5rem",
                                        background: "white",
                                        color: "var(--muted)",
                                        border: "1px solid var(--border)",
                                        borderRadius: "8px",
                                        cursor: "pointer",
                                        fontWeight: "600",
                                        transition: "all 0.2s ease",
                                    }}
                                    disabled={subiendo}
                                    onMouseEnter={(e) => {
                                        if (!subiendo) e.currentTarget.style.backgroundColor = "#f5f5f5";
                                    }}
                                    onMouseLeave={(e) => {
                                        e.currentTarget.style.backgroundColor = "white";
                                    }}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    style={{
                                        padding: "0.75rem 1.5rem",
                                        background: subiendo ? "#ccc" : "var(--primary)",
                                        color: "white",
                                        border: "none",
                                        borderRadius: "8px",
                                        cursor: subiendo ? "not-allowed" : "pointer",
                                        fontWeight: "600",
                                        transition: "all 0.2s ease",
                                    }}
                                    disabled={subiendo}
                                    onMouseEnter={(e) => {
                                        if (!subiendo) e.currentTarget.style.opacity = "0.9";
                                    }}
                                    onMouseLeave={(e) => {
                                        e.currentTarget.style.opacity = "1";
                                    }}
                                >
                                    {subiendo ? '⏳ Guardando...' : '✓ Guardar Cambios'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </Modal>
            
            <Modal open={procesarModalOpen} onClose={() => setProcesarModalOpen(false)}>
                <div style={{ maxWidth: "600px", background: "white", padding: "1.25rem 1.5rem", borderRadius: "12px", boxShadow: "0 10px 30px rgba(2,6,23,0.08)", color: "#0f172a" }}>
                    <h2 style={{ fontSize: "1.25rem", fontWeight: "800", marginBottom: "0.75rem" }}>Opciones de procesamiento</h2>
                    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                        <div>
                            <h3 style={{ margin: "0 0 0.5rem 0", fontSize: "1rem", fontWeight: 700 }}>Opciones (Sí / No)</h3>
                            <label style={{ display: "block", marginBottom: "0.5rem", color: "#0f172a" }}>
                                <input type="checkbox" checked={incluyeDireccion} onChange={(e) => setIncluyeDireccion(e.target.checked)} style={{ marginRight: "0.5rem" }} />
                                ¿Quiere que se añada la dirección registrada al anuncio?
                            </label>
                            <label style={{ display: "block", color: "#0f172a" }}>
                                <input type="checkbox" checked={incluyeTelefono} onChange={(e) => setIncluyeTelefono(e.target.checked)} style={{ marginRight: "0.5rem" }} />
                                ¿Quieres que se añada el número de teléfono registrado del usuario?
                            </label>
                        </div>

                        <div>
                            <h3 style={{ margin: "0 0 0.5rem 0", fontSize: "1rem", fontWeight: 700 }}>¿Tiene alguna idea del diseño en mente para el anuncio? (opcional)</h3>
                            <textarea value={ideaDiseno} onChange={(e) => setIdeaDiseno(e.target.value)} placeholder="Sé específico: colores, estilo, disposición del texto, elementos a destacar..." style={{ width: "100%", minHeight: "120px", padding: "0.75rem", borderRadius: "8px", border: "1px solid var(--border)", boxSizing: "border-box", fontFamily: "inherit", background: "#fff", color: "#0f172a" }} />
                        </div>

                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", paddingTop: "0.5rem" }}>
                            <button onClick={() => setProcesarModalOpen(false)} style={{ padding: "0.6rem 1rem", borderRadius: "8px", border: "1px solid var(--border)", background: "white", color: "var(--muted)" }}>Cancelar</button>
                            <button onClick={submitProcesarOptions} style={{ padding: "0.6rem 1rem", borderRadius: "8px", background: "var(--primary)", color: "white", border: "none" }}>Procesar</button>
                        </div>
                    </div>
                </div>
            </Modal>

            <Modal open={Words} onClose={() => setWords(false)}>
                <div style={{ maxWidth: "800px" }}>
                    <h2 style={{ fontSize: "1.5rem", fontWeight: "800", marginBottom: "1.5rem", color: "#0f172a" }}>
                        📊 Palabras Procesadas
                    </h2>
                    {procesados.length > 0 ? (
                        <div style={{ marginBottom: "2rem" }}>
                            <p style={{ color: "#0f172a", fontWeight: "600", marginBottom: "1rem" }}>Palabras clave encontradas:</p>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
                                {procesados.map((p, index) => (
                                    <div 
                                        key={index}
                                        style={{
                                            background: "linear-gradient(135deg, #eef2ff, #c7d2fe)",
                                            padding: "0.75rem 1rem",
                                            borderRadius: "8px",
                                            border: "1px solid #2563eb",
                                        }}
                                    >
                                        <span style={{ color: "#0f172a", fontWeight: "600" }}>{p.palabra}</span>
                                        <span style={{ color: "#2563eb", fontWeight: "700", marginLeft: "0.5rem" }}>
                                            {(p.score * 100).toFixed(1)}%
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <p style={{ color: "#6b7280", fontStyle: "italic" }}>No hay palabras procesadas</p>
                    )}
                </div>

                <div style={{ marginTop: "2rem", paddingTop: "2rem", borderTop: "2px solid #e6e9ef" }}>
                    <h2 style={{ fontSize: "1.5rem", fontWeight: "800", marginBottom: "1.5rem", color: "#0f172a" }}>
                        Frases generadas
                    </h2>
                    {frasesGeneradas.length > 0 ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                            {frasesGeneradas.map((frase, index) => (
                                <div
                                    key={index}
                                    style={{
                                        background: "linear-gradient(135deg, #fef3c7, #fde68a)",
                                        padding: "1rem",
                                        borderRadius: "8px",
                                        border: "1px solid #f59e0b",
                                        color: "#92400e",
                                    }}
                                >
                                    <p style={{ margin: "0", fontWeight: "500", lineHeight: "1.5" }}>
                                        {frase}
                                    </p>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p style={{ color: "#6b7280", fontStyle: "italic" }}>No hay frases generadas</p>
                    )}
                </div>

                <div style={{ marginTop: "2rem", paddingTop: "2rem", borderTop: "2px solid #e6e9ef" }}>
                    <h2 style={{ fontSize: "1.5rem", fontWeight: "800", marginBottom: "1.5rem", color: "#0f172a" }}>
                        🖼️ Imagen generada y coincidencias
                    </h2>
                    {imagenGenerada ? (
                        <div style={{ marginBottom: "1.5rem" }}>
                            <h3 style={{ margin: "0 0 0.75rem 0", color: "#0f172a", fontWeight: "700" }}>
                                Imagen generada por el backend
                            </h3>
                            <div style={{ borderRadius: "12px", overflow: "hidden", border: "1px solid #e6e9ef", background: "white" }}>
                                <img
                                    src={imagenGenerada}
                                    alt="Imagen generada"
                                    style={{ width: "100%", height: "360px", objectFit: "contain", background: "#f5f5f5" }}
                                />
                            </div>
                            <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                                <a href={imagenGenerada || "#"} download={`anuncio_${Date.now()}.png`} style={{ padding: "0.5rem 0.75rem", background: "#0f172a", color: "white", borderRadius: "8px", textDecoration: "none", fontWeight: 700 }}>Descargar imagen</a>
                            </div>
                        </div>
                    ) : (
                        <p style={{ color: "#6b7280", fontStyle: "italic", marginBottom: "1rem" }}>
                            No se generó ninguna imagen publicitaria.
                        </p>
                    )}

                    {imagenesCoincidentes.length > 0 ? (
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.5rem" }}>
                            {imagenesCoincidentes.map((img) => (
                                <div key={img.id} style={{ borderRadius: "8px", overflow: "hidden", border: "1px solid #e6e9ef" }}>
                                    <img
                                        src={`data:image/jpeg;base64,${img.foto}`}
                                        alt={img.nombre}
                                        style={{ width: "100%", height: "280px", objectFit: "cover" }}
                                    />
                                    <div style={{ padding: "1rem", background: "white" }}>
                                        <p style={{ color: "#0f172a", fontWeight: "600", margin: "0 0 0.75rem 0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                            {img.nombre}
                                        </p>
                                        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                                            {img.coincidencias.map((c, i) => (
                                                <span
                                                    key={i}
                                                    style={{
                                                        fontSize: "0.75rem",
                                                        background: "#dbeafe",
                                                        color: "#1e40af",
                                                        padding: "0.25rem 0.75rem",
                                                        borderRadius: "12px",
                                                        fontWeight: "500",
                                                    }}
                                                >
                                                    {c}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p style={{ color: "#6b7280", fontStyle: "italic", textAlign: "center" }}>
                            Ninguna imagen coincide con las palabras clave
                        </p>
                    )}
                </div>
            </Modal>
        </>
    );
}