const VERTEX_SHADER = `
	attribute vec2 position;
	void main() {
		gl_Position = vec4( position, 0.0, 1.0 );
	}
`;

// Brushed metal with a diffraction grating that runs around the center, lit by one point light.
const FRAGMENT_SHADER = `
	precision highp float;
	uniform vec2 size;
	uniform vec2 light;
	uniform float pixelRatio;

	vec2 hash( vec2 p ) {
		return fract( sin( vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 );
	}

	float noise( vec2 p ) {
		vec2 i = floor( p );
		vec2 f = fract( p );
		f = f * f * ( 3.0 - 2.0 * f );
		return mix(
			mix( hash( i ).x, hash( i + vec2( 1.0, 0.0 ) ).x, f.x ),
			mix( hash( i + vec2( 0.0, 1.0 ) ).x, hash( i + vec2( 1.0, 1.0 ) ).x, f.x ),
			f.y
		);
	}

	// The color of a wavelength in nanometers.
	vec3 spectrum( float wavelength ) {
		float x = ( wavelength - 400.0 ) / 300.0;
		vec3 d = vec3( 3.545, 2.867, 2.294 ) * ( x - vec3( 0.6955, 0.4942, 0.2827 ) );
		return clamp( 1.0 - d * d - vec3( 0.0232, 0.1594, 0.5352 ), 0.0, 1.0 );
	}

	void main() {
		vec2 p = vec2( gl_FragCoord.x / pixelRatio, size.y - gl_FragCoord.y / pixelRatio ) - size * 0.5;
		vec2 tilt = ( vec2( noise( p * 0.03 ), noise( p * 0.03 + 40.0 ) ) - 0.5 ) * 0.25;
		float angle = atan( p.y, p.x ) + 0.6;

		vec3 normal = normalize( vec3( -tilt, 1.0 ) );
		vec3 toEye = normalize( vec3( -p, 900.0 ) );
		vec3 toLight = normalize( vec3( light - p, 300.0 ) );
		vec2 groove = vec2( cos( angle ), sin( angle ) );
		vec3 tangent = normalize( vec3( groove, dot( tilt, groove ) ) );

		float path = abs( dot( toLight, tangent ) + dot( toEye, tangent ) ) * 2100.0;
		vec3 rainbow = spectrum( path ) + spectrum( path / 2.0 ) * 0.95 + spectrum( path / 3.0 ) * 0.6;
		float gray = dot( rainbow, vec3( 0.333 ) );

		float highlight = max( dot( normal, normalize( toEye + toLight ) ), 0.0 );
		float reflection = 0.5 * sin( dot( reflect( -toEye, normal ).xy, vec2( 5.0, 8.0 ) ) + p.x * 0.006 );

		vec3 color = vec3( 0.68, 0.69, 0.76 ) + 0.2 * reflection;
		color += ( rainbow - gray ) * ( 0.42 + 0.2 * pow( highlight, 8.0 ) );
		color += pow( highlight, 260.0 ) * 0.55;
		color += ( hash( gl_FragCoord.xy ).x - 0.5 ) * 0.05;
		gl_FragColor = vec4( clamp( color, 0.0, 1.0 ), 1.0 );
	}
`;

export interface FoilRenderer {
	canvas: HTMLCanvasElement;
	/** Draws the foil at a size in CSS pixels, with the light at an offset from its center. */
	draw( width: number, height: number, lightX: number, lightY: number, pixelRatio: number ): void;
	dispose(): void;
}

/**
 * Returns null where WebGL isn't available.
 */
export function createFoilRenderer(): FoilRenderer | null {
	const canvas = document.createElement( 'canvas' );
	const gl = canvas.getContext( 'webgl', { premultipliedAlpha: false } );
	const program = gl?.createProgram();
	if ( ! gl || ! program ) {
		return null;
	}

	for ( const [ type, source ] of [
		[ gl.VERTEX_SHADER, VERTEX_SHADER ],
		[ gl.FRAGMENT_SHADER, FRAGMENT_SHADER ],
	] as const ) {
		const shader = gl.createShader( type );
		if ( ! shader ) {
			return null;
		}
		gl.shaderSource( shader, source );
		gl.compileShader( shader );
		gl.attachShader( program, shader );
	}
	gl.linkProgram( program );
	if ( ! gl.getProgramParameter( program, gl.LINK_STATUS ) ) {
		return null;
	}
	gl.useProgram( program );

	// One triangle that covers the whole canvas.
	gl.bindBuffer( gl.ARRAY_BUFFER, gl.createBuffer() );
	gl.bufferData( gl.ARRAY_BUFFER, new Float32Array( [ -1, -1, 3, -1, -1, 3 ] ), gl.STATIC_DRAW );
	const position = gl.getAttribLocation( program, 'position' );
	gl.enableVertexAttribArray( position );
	gl.vertexAttribPointer( position, 2, gl.FLOAT, false, 0, 0 );

	const size = gl.getUniformLocation( program, 'size' );
	const light = gl.getUniformLocation( program, 'light' );
	const ratio = gl.getUniformLocation( program, 'pixelRatio' );

	return {
		canvas,
		draw( width, height, lightX, lightY, pixelRatio ) {
			canvas.width = width * pixelRatio;
			canvas.height = height * pixelRatio;
			gl.viewport( 0, 0, canvas.width, canvas.height );
			gl.uniform2f( size, width, height );
			gl.uniform2f( light, lightX, lightY );
			gl.uniform1f( ratio, pixelRatio );
			gl.drawArrays( gl.TRIANGLES, 0, 3 );
		},
		dispose() {
			gl.getExtension( 'WEBGL_lose_context' )?.loseContext();
		},
	};
}
