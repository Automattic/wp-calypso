/** Space around the dialog for the foil to draw in, in pixels. */
export const FOIL_OUTSET = 6;

const VERTEX_SHADER = `
attribute vec2 position;
void main() {
	gl_Position = vec4( position, 0., 1. );
}`;

// Foil on a card that tilts: a band of light crosses it diagonally, and the colors depend on how
// far each point is from the band.
const FRAGMENT_SHADER = `
precision highp float;
uniform vec2 size;
uniform float sweep;
uniform float front;
uniform float pixelRatio;
uniform float radius;
uniform float strength;
uniform float tint;

vec2 hash( vec2 p ) {
	return fract( sin( vec2( dot( p, vec2( 127.1, 311.7 ) ), dot( p, vec2( 269.5, 183.3 ) ) ) ) * 43758.5453 );
}

float noise( vec2 p ) {
	vec2 i = floor( p );
	vec2 f = fract( p );
	f = f * f * ( 3. - 2. * f );
	return mix(
		mix( hash( i ).x, hash( i + vec2( 1, 0 ) ).x, f.x ),
		mix( hash( i + vec2( 0, 1 ) ).x, hash( i + vec2( 1, 1 ) ).x, f.x ),
		f.y
	);
}

// A smooth loop through the rainbow, one lap per unit.
vec3 rainbow( float phase ) {
	return .5 + .5 * cos( 6.2832 * ( phase + vec3( 0., .33, .67 ) ) );
}

// Distance to the edge of the dialog: negative inside, positive outside.
float edgeDistance( vec2 p ) {
	vec2 q = abs( p ) - ( size * .5 - ${ FOIL_OUTSET }. ) + radius;
	return length( max( q, 0. ) ) + min( max( q.x, q.y ), 0. ) - radius;
}

void main() {
	vec2 p = vec2( gl_FragCoord.x / pixelRatio, size.y - gl_FragCoord.y / pixelRatio ) - size * .5;

	float edge = edgeDistance( p );
	float thickness = 1. + 3. * strength;
	// Half a screen pixel: sharp sides, without jagged corners.
	float feather = .5 / pixelRatio;
	float alpha = smoothstep( -feather, feather, edge ) * ( 1. - smoothstep( thickness - feather, thickness + feather, edge ) );
	if ( alpha <= 0. ) {
		gl_FragColor = vec4( 0. );
		return;
	}
	// Where this point is on the diagonal, from -1 at the top left corner to 1 at the bottom right.
	float along = 2. * dot( p, size ) / dot( size, size );
	float fromBand = along - sweep;
	float band = exp( -fromBand * fromBand * 7. );
	// The foil shows up to the front, with a wide, soft edge.
	float revealed = 1. - smoothstep( front, front + .6, along );
	alpha *= strength * revealed * mix( .3, 1., band );

	float grain = noise( p * .002 );
	vec3 color = mix( vec3( .95 ), rainbow( fromBand * 1.75 + grain * 1.35 ), tint + .35 * band );
	// Flecks stay in place, and each one flashes when the band reaches its own angle.
	float facet = noise( p * .04 + 80. ) - .5;
	float flash = smoothstep( 0., 1., 1. - abs( fromBand + facet * .45 ) * 4.7 );
	color += flash * .54 + band * band * .18;
	color = mix( vec3( dot( color, vec3( .299, .587, .114 ) ) ), color, .95 ) * 1.04;
	gl_FragColor = vec4( clamp( color, 0., 1. ) * alpha, alpha );
}`;

export interface FoilFrame {
	/** Size of the canvas in CSS pixels, `FOIL_OUTSET` included. */
	width: number;
	height: number;
	/** Corner radius of the dialog, in CSS pixels. */
	radius: number;
	/** Position of the band of light, from -1 at the top left corner to 1 at the bottom right. */
	sweep: number;
	/** How far along the same diagonal the foil is revealed. At 1, all of it. */
	front: number;
	/** From 0, invisible, to 1, the full moment. */
	strength: number;
	/** How much color the foil has away from the band, from 0, silver, to 1. */
	tint: number;
}

/**
 * Prepares a canvas to draw the foil, and returns the function that draws a frame. Returns `null`
 * when the browser can't draw it, so the dialog shows without the foil.
 */
export function createFoil( canvas: HTMLCanvasElement ) {
	const gl = canvas.getContext( 'webgl', { antialias: false, depth: false } );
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

	const uniform = ( name: string ) => gl.getUniformLocation( program, name );
	const uniforms = {
		size: uniform( 'size' ),
		sweep: uniform( 'sweep' ),
		front: uniform( 'front' ),
		pixelRatio: uniform( 'pixelRatio' ),
		radius: uniform( 'radius' ),
		strength: uniform( 'strength' ),
		tint: uniform( 'tint' ),
	};

	return ( { width, height, radius, sweep, front, strength, tint }: FoilFrame ) => {
		const pixelRatio = Math.min( window.devicePixelRatio || 1, 2 );
		const pixelWidth = Math.round( width * pixelRatio );
		const pixelHeight = Math.round( height * pixelRatio );
		// Setting a canvas's size clears it, even to the same value.
		if ( canvas.width !== pixelWidth || canvas.height !== pixelHeight ) {
			canvas.width = pixelWidth;
			canvas.height = pixelHeight;
		}
		gl.viewport( 0, 0, pixelWidth, pixelHeight );
		gl.uniform2f( uniforms.size, width, height );
		gl.uniform1f( uniforms.sweep, sweep );
		gl.uniform1f( uniforms.front, front );
		gl.uniform1f( uniforms.pixelRatio, pixelRatio );
		gl.uniform1f( uniforms.radius, radius );
		gl.uniform1f( uniforms.strength, strength );
		gl.uniform1f( uniforms.tint, tint );
		gl.drawArrays( gl.TRIANGLES, 0, 3 );
	};
}
