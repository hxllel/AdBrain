import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "react-router-dom";
import { useDropzone } from "react-dropzone";
import Modal from "./Modal";

interface Producto {
    id: string;
    nombre: string;
    precio: number;
    descripcion: string;
    imagenes?: string[]; // Añadimos campo para imágenes
}

interface ImageFile extends File {
    preview?: string;
}

export default function Productos() {
    const API = "http://localhost:3000";
    const [productos, setProductos] = useState<Producto[]>([]);
    const { id } = useParams();
    const [AddProduct, setAddProduct] = useState(false);
    
    // Estados para el formulario
    const [nombre, setNombre] = useState("");
    const [precio, setPrecio] = useState("");
    const [descripcion, setDescripcion] = useState("");
    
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

    return (
        <div>
            <h1>Productos</h1>

            <button onClick={() => setAddProduct(true)}>
                Agregar un producto
            </button>

            <table>
                <thead>
                    <tr>
                        <th>Nombre</th>
                        <th>Precio</th>
                        <th>Descripción</th>
                        <th>Imágenes</th>
                        <th>Acciones</th>
                    </tr>
                </thead>
                <tbody>
                    {productos.length > 0 ? (
                        productos.map((producto) => (
                            <tr key={producto.id}>
                                <td>{producto.nombre}</td>
                                <td>${producto.precio?.toFixed(2)}</td>
                                <td>{producto.descripcion}</td>
                                <td>
                                    {producto.imagenes && producto.imagenes.length > 0 ? (
                                        <div className="flex gap-1">
                                            {producto.imagenes.slice(0, 3).map((img, idx) => (
                                                <img 
                                                    key={idx}
                                                    src={`${API}${img}`}
                                                    alt=""
                                                    className="w-8 h-8 object-cover rounded"
                                                />
                                            ))}
                                            {producto.imagenes.length > 3 && (
                                                <span>+{producto.imagenes.length - 3}</span>
                                            )}
                                        </div>
                                    ) : (
                                        <span>Sin imágenes</span>
                                    )}
                                </td>
                                <td></td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={5}>No hay productos registrados</td>
                        </tr>
                    )}
                </tbody>
            </table>

            <Modal open={AddProduct} onClose={handleCloseModal}>
                <div className="p-4 max-w-2xl">
                    <h2 className="text-xl font-bold mb-4">Agregar Producto</h2>
                    
                    <form onSubmit={handleSubmit}>
                        <div className="space-y-4">
                            {/* Campos del formulario */}
                            <div>
                                <label className="block mb-1">Nombre:</label>
                                <input
                                    type="text"
                                    value={nombre}
                                    onChange={(e) => setNombre(e.target.value)}
                                    className="w-full p-2 border rounded"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block mb-1">Precio:</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={precio}
                                    onChange={(e) => setPrecio(e.target.value)}
                                    className="w-full p-2 border rounded"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block mb-1">Descripción:</label>
                                <textarea
                                    value={descripcion}
                                    onChange={(e) => setDescripcion(e.target.value)}
                                    className="w-full p-2 border rounded"
                                    rows={3}
                                    required
                                />
                            </div>

                            {/* Dropzone para imágenes */}
                            <div>
                                <label className="block mb-1">Imágenes del producto:</label>
                                <div
                                    {...getRootProps()}
                                    className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors
                                        ${isDragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-gray-400'}`}
                                >
                                    <input {...getInputProps()} />
                                    {isDragActive ? (
                                        <p>Suelta las imágenes aquí...</p>
                                    ) : (
                                        <div>
                                            <p>Arrastra imágenes o haz clic para seleccionar</p>
                                            <p className="text-sm text-gray-500 mt-1">
                                                Formatos: JPG, PNG, GIF, WEBP (Máx. 10MB por imagen)
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Previews de imágenes */}
                            {previews.length > 0 && (
                                <div>
                                    <h3 className="font-semibold mb-2">
                                        Imágenes seleccionadas ({previews.length})
                                    </h3>
                                    <div className="grid grid-cols-4 gap-2">
                                        {previews.map((preview, index) => (
                                            <div key={index} className="relative group">
                                                <img
                                                    src={preview}
                                                    alt={`Preview ${index + 1}`}
                                                    className="w-full h-20 object-cover rounded-lg border"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => eliminarImagen(index)}
                                                    className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Botones */}
                            <div className="flex justify-end gap-2 pt-4">
                                <button
                                    type="button"
                                    onClick={handleCloseModal}
                                    className="px-4 py-2 text-gray-600 hover:text-gray-800 border rounded"
                                    disabled={subiendo}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 disabled:bg-gray-300"
                                    disabled={subiendo}
                                >
                                    {subiendo ? 'Guardando...' : 'Agregar Producto'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </Modal>
        </div>
    );
}