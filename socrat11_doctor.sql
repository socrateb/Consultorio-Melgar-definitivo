-- phpMyAdmin SQL Dump
-- version 4.8.4
-- https://www.phpmyadmin.net/
--
-- Servidor: 127.0.0.1
-- Tiempo de generación: 01-03-2026 a las 22:35:05
-- Versión del servidor: 10.1.37-MariaDB
-- Versión de PHP: 7.3.0

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET AUTOCOMMIT = 0;
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Base de datos: `socrat11_doctor`
--

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `antecedentes_medicos`
--

CREATE TABLE `antecedentes_medicos` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `paciente_id` bigint(20) UNSIGNED NOT NULL,
  `alergias` text COLLATE utf8mb4_unicode_ci,
  `enfermedades_cronicas` text COLLATE utf8mb4_unicode_ci,
  `cirugias` text COLLATE utf8mb4_unicode_ci,
  `antecedentes_familiares` text COLLATE utf8mb4_unicode_ci,
  `habitos` text COLLATE utf8mb4_unicode_ci,
  `medicamentos_actuales` text COLLATE utf8mb4_unicode_ci,
  `actualizado_por` bigint(20) UNSIGNED DEFAULT NULL,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `archivos`
--

CREATE TABLE `archivos` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `paciente_id` bigint(20) UNSIGNED NOT NULL,
  `consulta_id` bigint(20) UNSIGNED DEFAULT NULL,
  `tipo_archivo` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nombre_original` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `url_o_ruta` varchar(600) COLLATE utf8mb4_unicode_ci NOT NULL,
  `subido_por` bigint(20) UNSIGNED DEFAULT NULL,
  `subido_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `bitacora_auditoria`
--

CREATE TABLE `bitacora_auditoria` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `usuario_id` bigint(20) UNSIGNED DEFAULT NULL,
  `accion` enum('crear','actualizar','eliminar','login','exportar','ver','anular') COLLATE utf8mb4_unicode_ci NOT NULL,
  `entidad` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entidad_id` bigint(20) UNSIGNED DEFAULT NULL,
  `antes_json` longtext COLLATE utf8mb4_unicode_ci,
  `despues_json` longtext COLLATE utf8mb4_unicode_ci,
  `ip` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `consultas`
--

CREATE TABLE `consultas` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `paciente_id` bigint(20) UNSIGNED NOT NULL,
  `doctor_id` bigint(20) UNSIGNED NOT NULL,
  `fecha_consulta` datetime NOT NULL,
  `motivo` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `anamnesis` text COLLATE utf8mb4_unicode_ci,
  `examen_fisico` text COLLATE utf8mb4_unicode_ci,
  `evaluacion` text COLLATE utf8mb4_unicode_ci,
  `plan` text COLLATE utf8mb4_unicode_ci,
  `presion_arterial` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `frecuencia_cardiaca` int(11) DEFAULT NULL,
  `peso_kg` decimal(6,2) DEFAULT NULL,
  `estatura_m` decimal(4,2) DEFAULT NULL,
  `estado` enum('abierta','cerrada','anulada') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cerrada',
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `consultas`
--

INSERT INTO `consultas` (`id`, `paciente_id`, `doctor_id`, `fecha_consulta`, `motivo`, `anamnesis`, `examen_fisico`, `evaluacion`, `plan`, `presion_arterial`, `frecuencia_cardiaca`, `peso_kg`, `estatura_m`, `estado`, `creado_en`, `actualizado_en`) VALUES
(1, 3, 1, '2026-03-01 16:04:22', 'DOLOR ABDOMINAL', 'PACIENTE OPERADO DE APENDICE, SUFRE DE DIABETES', 'Cabeza y Cuello: Pupilas isocóricas y fotorreactivas. Mucosas orales húmedas. Cuello cilíndrico, no se palpan adenopatías ni bocio.\nTórax Cardiovascular: Ruidos cardíacos rítmicos y sincrónicos con el pulso, no se auscultan soplos.\nTórax Pulmonar: Murmullo vesicular presente, claro, sin ruidos agregados (sibilancias o estertores).', 'SE EVALUO EL ABDOMEN DEL PACIENTE', 'DEBE HACERSE EXAMENES GENERALES Y ECO ABDMINAL', NULL, 0, '0.00', '0.00', 'abierta', '2026-03-01 13:04:22', '2026-03-01 13:04:22');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `consulta_diagnosticos`
--

CREATE TABLE `consulta_diagnosticos` (
  `consulta_id` bigint(20) UNSIGNED NOT NULL,
  `diagnostico_id` bigint(20) UNSIGNED NOT NULL,
  `notas` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `diagnosticos`
--

CREATE TABLE `diagnosticos` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `codigo` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nombre` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `medicamentos`
--

CREATE TABLE `medicamentos` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `nombre` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `forma_farmaceutica` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `concentracion` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `principio_activo` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `pacientes`
--

CREATE TABLE `pacientes` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `tipo_documento` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `numero_documento` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nombres` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `apellidos` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `fecha_nacimiento` date DEFAULT NULL,
  `sexo` enum('M','F','X') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `telefono` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `direccion` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contacto_emergencia_nombre` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contacto_emergencia_tel` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `seguro` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notas` text COLLATE utf8mb4_unicode_ci,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `pacientes`
--

INSERT INTO `pacientes` (`id`, `tipo_documento`, `numero_documento`, `nombres`, `apellidos`, `fecha_nacimiento`, `sexo`, `telefono`, `email`, `direccion`, `contacto_emergencia_nombre`, `contacto_emergencia_tel`, `seguro`, `notas`, `creado_en`, `actualizado_en`) VALUES
(1, 'DNI', '15046207', 'SOCRATE FRANCISCO', 'BOLIVAR PERNIL', '1981-12-31', 'M', '974065133', 'socrateb@gmail.com', 'Los Pescadores 4568', 'Rosmaryh Herrera', '0425152563', 'Masvida', 'Apendice Fuera...', '2026-02-23 21:40:35', '2026-02-23 21:40:35'),
(2, 'DNI', '10156874', 'VANESA ALEJANDRA', 'BATISTA CAICEDO', '1970-12-31', 'F', '974065133', 'socrateb@gmail.com', 'LOS PINOS 2235', 'JUAN PEREZ', '97415874', 'NO TIENE', 'CALCULOS RENALES', '2026-02-23 22:27:27', '2026-02-23 22:27:27'),
(3, 'C.I', '12323260', 'ANNY ROSMARY', 'HERRERA TREJO', '1976-04-22', 'F', '04163256874', 'socrateb@gmail.com', 'Los Pescadores 4568', 'SOCRATE BOLIVAR', '04163254874', 'FONASA', 'ALERGIA AL ACETAMINOFEN', '2026-03-01 12:19:36', '2026-03-01 12:19:36'),
(4, 'C.I', '15046208', 'FRANCO JOSE', 'BOLIVAR PEREZ', '1985-12-31', 'M', '974065133', 'socrateb@gmail.com', 'lalalala', 'ROSMARY HERRERA', '04243569854', 'FONASA', 'ALERGICO A LOS GATOS', '2026-03-01 17:42:06', '2026-03-01 17:42:06'),
(5, 'C.I', '12323250', 'JOSE RAFAEL', 'AGAPITO LINARES', '1987-12-31', 'M', '974065133', 'socrateb@gmail.com', 'lalalalaAAAA', 'AAAAAAA AAAAAA', '1565616586', 'BLABLA', 'ALERGICO A LOS PERROS', '2026-03-01 17:46:06', '2026-03-01 17:46:06'),
(6, 'C.I', '154620209', 'NANCY MARIA', 'GOMEZ LINARES', '1981-12-12', 'M', '974065133', 'socrateb@gmail.com', 'lalalala', 'FDSFSDSD FSDFDSDFS', '1515616516', 'DFSDFSF', 'FDSFSDFDSF', '2026-03-01 17:47:18', '2026-03-01 17:47:18'),
(7, 'C.I', '8164749', 'ANA MARIA', 'GUILLEN', '1975-12-18', 'F', '974065133', 'socrateb@gmail.com', 'lalalala', 'FSDFSDF FSDFSDF', '15654864', 'SDFDSFS', 'LÑKSDKSDFÑÑL LÑKFSDÑLKLÑFKSDLÑ LÑSDFKLÑSDKÑLKSDF', '2026-03-01 17:52:58', '2026-03-01 17:52:58');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `recetas`
--

CREATE TABLE `recetas` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `consulta_id` bigint(20) UNSIGNED NOT NULL,
  `paciente_id` bigint(20) UNSIGNED NOT NULL,
  `doctor_id` bigint(20) UNSIGNED NOT NULL,
  `emitida_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `notas` text COLLATE utf8mb4_unicode_ci,
  `estado` enum('activa','anulada') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'activa',
  `url_pdf` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `recetas`
--

INSERT INTO `recetas` (`id`, `consulta_id`, `paciente_id`, `doctor_id`, `emitida_en`, `notas`, `estado`, `url_pdf`, `creado_en`) VALUES
(1, 1, 3, 1, '2026-03-01 13:08:12', NULL, 'activa', NULL, '2026-03-01 13:08:12');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `receta_items`
--

CREATE TABLE `receta_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `receta_id` bigint(20) UNSIGNED NOT NULL,
  `medicamento_id` bigint(20) UNSIGNED DEFAULT NULL,
  `medicamento_libre` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `dosis` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `via_administracion` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `frecuencia` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `horario` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `duracion_dias` int(11) NOT NULL,
  `fecha_inicio` date DEFAULT NULL,
  `instrucciones` text COLLATE utf8mb4_unicode_ci,
  `cantidad` int(11) DEFAULT NULL,
  `repeticiones` int(11) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `receta_items`
--

INSERT INTO `receta_items` (`id`, `receta_id`, `medicamento_id`, `medicamento_libre`, `dosis`, `via_administracion`, `frecuencia`, `horario`, `duracion_dias`, `fecha_inicio`, `instrucciones`, `cantidad`, `repeticiones`) VALUES
(1, 1, NULL, 'ACETAMINOFEN', '1 CAPSULA', 'ORAL', 'CADA 8 HORAS', 'CUALQUIERA', 15, '2026-03-01', 'TOMAR CON AGUA O JUGO', 0, 0);

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `tratamientos`
--

CREATE TABLE `tratamientos` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `paciente_id` bigint(20) UNSIGNED NOT NULL,
  `creado_desde_receta_id` bigint(20) UNSIGNED DEFAULT NULL,
  `titulo` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `fecha_inicio` date NOT NULL,
  `fecha_fin` date DEFAULT NULL,
  `estado` enum('activo','completado','pausado') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'activo',
  `notas` text COLLATE utf8mb4_unicode_ci,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `usuarios`
--

CREATE TABLE `usuarios` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `usuario` varchar(60) COLLATE utf8mb4_unicode_ci NOT NULL,
  `hash_password` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nombre_completo` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `rol` enum('admin','doctor','asistente','solo_lectura') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'doctor',
  `activo` tinyint(1) NOT NULL DEFAULT '1',
  `ultimo_login` datetime DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `actualizado_en` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `usuarios`
--

INSERT INTO `usuarios` (`id`, `usuario`, `hash_password`, `nombre_completo`, `rol`, `activo`, `ultimo_login`, `creado_en`, `actualizado_en`) VALUES
(1, 'melgar', '$2y$10$blOtjP9/l1XTk7ujHDAYy.duMmZWib2cicoeI1WCXqRDxWgLMQTfK', 'Dr. Melgar Bolivar', 'doctor', 1, '2026-03-01 16:53:49', '2026-02-23 12:12:08', '2026-03-01 16:53:49');

--
-- Índices para tablas volcadas
--

--
-- Indices de la tabla `antecedentes_medicos`
--
ALTER TABLE `antecedentes_medicos`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_antecedentes_por_paciente` (`paciente_id`),
  ADD KEY `idx_antecedentes_actualizado_por` (`actualizado_por`);

--
-- Indices de la tabla `archivos`
--
ALTER TABLE `archivos`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_archivos_paciente_fecha` (`paciente_id`,`subido_en`),
  ADD KEY `idx_archivos_consulta` (`consulta_id`),
  ADD KEY `fk_archivos_usuario` (`subido_por`);

--
-- Indices de la tabla `bitacora_auditoria`
--
ALTER TABLE `bitacora_auditoria`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_bitacora_entidad` (`entidad`,`entidad_id`),
  ADD KEY `idx_bitacora_usuario_fecha` (`usuario_id`,`creado_en`);

--
-- Indices de la tabla `consultas`
--
ALTER TABLE `consultas`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_consultas_paciente_fecha` (`paciente_id`,`fecha_consulta`),
  ADD KEY `idx_consultas_doctor_fecha` (`doctor_id`,`fecha_consulta`);

--
-- Indices de la tabla `consulta_diagnosticos`
--
ALTER TABLE `consulta_diagnosticos`
  ADD PRIMARY KEY (`consulta_id`,`diagnostico_id`),
  ADD KEY `idx_cd_diagnostico` (`diagnostico_id`);

--
-- Indices de la tabla `diagnosticos`
--
ALTER TABLE `diagnosticos`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_diagnosticos_codigo` (`codigo`),
  ADD KEY `idx_diagnosticos_nombre` (`nombre`(191));

--
-- Indices de la tabla `medicamentos`
--
ALTER TABLE `medicamentos`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_medicamentos_nombre` (`nombre`(191));

--
-- Indices de la tabla `pacientes`
--
ALTER TABLE `pacientes`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_pacientes_doc` (`tipo_documento`,`numero_documento`),
  ADD KEY `idx_pacientes_apellidos` (`apellidos`,`nombres`),
  ADD KEY `idx_pacientes_email` (`email`);

--
-- Indices de la tabla `recetas`
--
ALTER TABLE `recetas`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_recetas_paciente_fecha` (`paciente_id`,`emitida_en`),
  ADD KEY `idx_recetas_doctor_fecha` (`doctor_id`,`emitida_en`),
  ADD KEY `idx_recetas_consulta` (`consulta_id`);

--
-- Indices de la tabla `receta_items`
--
ALTER TABLE `receta_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_items_receta` (`receta_id`),
  ADD KEY `idx_items_medicamento` (`medicamento_id`);

--
-- Indices de la tabla `tratamientos`
--
ALTER TABLE `tratamientos`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_trat_paciente_estado` (`paciente_id`,`estado`),
  ADD KEY `idx_trat_receta` (`creado_desde_receta_id`);

--
-- Indices de la tabla `usuarios`
--
ALTER TABLE `usuarios`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uk_usuarios_usuario` (`usuario`),
  ADD KEY `idx_usuarios_rol` (`rol`),
  ADD KEY `idx_usuarios_activo` (`activo`);

--
-- AUTO_INCREMENT de las tablas volcadas
--

--
-- AUTO_INCREMENT de la tabla `antecedentes_medicos`
--
ALTER TABLE `antecedentes_medicos`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `archivos`
--
ALTER TABLE `archivos`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `bitacora_auditoria`
--
ALTER TABLE `bitacora_auditoria`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `consultas`
--
ALTER TABLE `consultas`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT de la tabla `diagnosticos`
--
ALTER TABLE `diagnosticos`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `medicamentos`
--
ALTER TABLE `medicamentos`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `pacientes`
--
ALTER TABLE `pacientes`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT de la tabla `recetas`
--
ALTER TABLE `recetas`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT de la tabla `receta_items`
--
ALTER TABLE `receta_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT de la tabla `tratamientos`
--
ALTER TABLE `tratamientos`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `usuarios`
--
ALTER TABLE `usuarios`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- Restricciones para tablas volcadas
--

--
-- Filtros para la tabla `antecedentes_medicos`
--
ALTER TABLE `antecedentes_medicos`
  ADD CONSTRAINT `fk_antecedentes_paciente` FOREIGN KEY (`paciente_id`) REFERENCES `pacientes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_antecedentes_usuario` FOREIGN KEY (`actualizado_por`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `archivos`
--
ALTER TABLE `archivos`
  ADD CONSTRAINT `fk_archivos_consulta` FOREIGN KEY (`consulta_id`) REFERENCES `consultas` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_archivos_paciente` FOREIGN KEY (`paciente_id`) REFERENCES `pacientes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_archivos_usuario` FOREIGN KEY (`subido_por`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `bitacora_auditoria`
--
ALTER TABLE `bitacora_auditoria`
  ADD CONSTRAINT `fk_bitacora_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `consultas`
--
ALTER TABLE `consultas`
  ADD CONSTRAINT `fk_consultas_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `usuarios` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_consultas_paciente` FOREIGN KEY (`paciente_id`) REFERENCES `pacientes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `consulta_diagnosticos`
--
ALTER TABLE `consulta_diagnosticos`
  ADD CONSTRAINT `fk_cd_consulta` FOREIGN KEY (`consulta_id`) REFERENCES `consultas` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_cd_diagnostico` FOREIGN KEY (`diagnostico_id`) REFERENCES `diagnosticos` (`id`) ON UPDATE CASCADE;

--
-- Filtros para la tabla `recetas`
--
ALTER TABLE `recetas`
  ADD CONSTRAINT `fk_recetas_consulta` FOREIGN KEY (`consulta_id`) REFERENCES `consultas` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_recetas_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `usuarios` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_recetas_paciente` FOREIGN KEY (`paciente_id`) REFERENCES `pacientes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `receta_items`
--
ALTER TABLE `receta_items`
  ADD CONSTRAINT `fk_items_medicamento` FOREIGN KEY (`medicamento_id`) REFERENCES `medicamentos` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_items_receta` FOREIGN KEY (`receta_id`) REFERENCES `recetas` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `tratamientos`
--
ALTER TABLE `tratamientos`
  ADD CONSTRAINT `fk_trat_paciente` FOREIGN KEY (`paciente_id`) REFERENCES `pacientes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_trat_receta` FOREIGN KEY (`creado_desde_receta_id`) REFERENCES `recetas` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
