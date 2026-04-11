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
    id: number;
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
    // Estados para el formulario
    const [nombre, setNombre] = useState("");
    const [precio, setPrecio] = useState("");
    const [descripcion, setDescripcion] = useState("");
    const [imagenesCoincidentes, setImagenesCoincidentes] = useState<ImagenCoincidencia[]>([]);
    // Estados para imágenes
    const [imagenes, setImagenes] = useState<ImageFile[]>([]);
    const [previews, setPreviews] = useState<string[]>([]);
    const [subiendo, setSubiendo] = useState(false);

    useEffect(() => {
        fetch(`${API}/Productos/${id}`, { credentials: "include" })
            .then((res) => res.json())
            .then((data) => {
                setProductos(data.productos);
            });
    }, [id]);

    // Configuración de dropzone
    const onDrop = useCallback((archivosAceptados: File[]) => {
        // Filtrar solo imágenes
        const imagenesValidas = archivosAceptados.filter(file => 
            file.type.startsWith('image/')
        );

        const nuevasPreviews = imagenesValidas.map(file => URL.createObjectURL(file));
        
        setImagenes(prev => [...prev, ...imagenesValidas]);
        setPreviews(prev => [...prev, ...nuevasPreviews]);
    }, []);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept: {
            'image/*': ['.jpeg', '.jpg', '.png', '.gif', '.webp']
        },
        multiple: true,
        maxSize: 10 * 1024 * 1024 // 10MB máximo por archivo
    });

    const eliminarImagen = (index: number) => {
        // Liberar la URL del objeto para evitar memory leaks
        URL.revokeObjectURL(previews[index]);
        
        setImagenes(prev => prev.filter((_, i) => i !== index));
        setPreviews(prev => prev.filter((_, i) => i !== index));
    };

    const limpiarFormulario = () => {
        setNombre("");
        setPrecio("");
        setDescripcion("");
        
        // Limpiar previews
        previews.forEach(preview => URL.revokeObjectURL(preview));
        setImagenes([]);
        setPreviews([]);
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

    // Limpiar previews cuando se cierra el modal sin guardar
    const handleCloseModal = () => {
        limpiarFormulario();
        setAddProduct(false);
    };

    const handleProcesarProducto = async (productoId: string) => {
    try {
        const response = await fetch(`${API}/Procesar/${productoId}`, {
            method: "POST",
            credentials: "include",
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
            setImagenesCoincidentes(data.imagenes ?? []);
        } else {
            throw new Error("Error al procesar el producto");
        }
    } catch (error) {
        console.error(error);
        alert("Error al procesar el producto");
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
                                <th style={{ textAlign: "left", padding: "1rem", fontWeight: "600" }}>Imágenes</th>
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
                                            <button style={{ padding: "0.5rem 1rem", background: "var(--primary)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "0.5rem" }}>Ver imágenes</button>
                                        </td>
                                        <td style={{ padding: "1rem" }}>
                                            <button style={{ padding: "0.5rem 1rem", background: "var(--primary)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "0.5rem" }}>Editar</button>
                                            <button style={{ padding: "0.5rem 1rem", background: "var(--danger)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer", marginRight: "0.5rem" }}>Borrar</button>
                                            <button onClick={()=>handleProcesarProducto(producto.id)} style={{ padding: "0.5rem 1rem", background: "var(--primary)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}>Procesar</button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={5} style={{ padding: "1rem", textAlign: "center", color: "var(--muted)" }}>No hay productos registrados</td>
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
                            {/* Nombre */}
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

                            {/* Precio */}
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

                            {/* Descripción */}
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

                            {/* Dropzone para imágenes */}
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

                            {/* Previews de imágenes - Grid Responsive */}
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

                            {/* Botones */}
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
                        🖼️ Imágenes con coincidencias
                    </h2>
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