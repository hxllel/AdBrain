import { Link } from "react-router-dom"
import "./MainPage.css"

export default function MainPage(){

    return(
        <div className="main-page-container">
            <h1>Main Page</h1>

            <div>
                <Link to="/CrearEmpresa" className="btn-link">Crear Empresa</Link>
            </div>
        </div>
    )
}