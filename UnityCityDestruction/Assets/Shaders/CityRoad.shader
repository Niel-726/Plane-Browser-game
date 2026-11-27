Shader "City/Road"
{
    Properties
    {
        _BaseColor ("Asphalt", Color) = (0.2,0.22,0.24,1)
        _LineColor ("Markings", Color) = (0.86,0.82,0.45,1)
        _RoadMask ("Neighbours N=1 E=2 S=4 W=8", Float) = 15
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }
        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_instancing
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; UNITY_VERTEX_INPUT_INSTANCE_ID };
            struct Varyings { float4 positionCS : SV_POSITION; float3 positionWS : TEXCOORD0; float3 normalWS : TEXCOORD1; UNITY_VERTEX_INPUT_INSTANCE_ID };

            UNITY_INSTANCING_BUFFER_START(Props)
                UNITY_DEFINE_INSTANCED_PROP(float4, _BaseColor)
                UNITY_DEFINE_INSTANCED_PROP(float4, _LineColor)
                UNITY_DEFINE_INSTANCED_PROP(float, _RoadMask)
            UNITY_INSTANCING_BUFFER_END(Props)

            Varyings vert(Attributes v)
            {
                Varyings o;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_TRANSFER_INSTANCE_ID(v, o);
                VertexPositionInputs p = GetVertexPositionInputs(v.positionOS.xyz);
                o.positionCS = p.positionCS;
                o.positionWS = p.positionWS;
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                return o;
            }

            float Bit(float mask, float bit) { return step(0.5, fmod(floor(mask / bit), 2.0)); }

            half4 frag(Varyings i) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                float4 base = UNITY_ACCESS_INSTANCED_PROP(Props, _BaseColor);
                float4 lineColor = UNITY_ACCESS_INSTANCED_PROP(Props, _LineColor);
                float mask = UNITY_ACCESS_INSTANCED_PROP(Props, _RoadMask);

                float ns = Bit(mask, 1.0) + Bit(mask, 4.0);
                float ew = Bit(mask, 2.0) + Bit(mask, 8.0);
                float2 cell = frac(i.positionWS.xz / 12.0);
                float dashV = step(1.0, ns) * step(0.7, frac(i.positionWS.z / 5.0))
                            * step(0.47, cell.x) * step(cell.x, 0.53);
                float dashH = step(1.0, ew) * step(0.7, frac(i.positionWS.x / 5.0))
                            * step(0.47, cell.y) * step(cell.y, 0.53);
                // Zebra stripes on all four approaches of a 3/4-way junction.
                float junction = step(3.0, ns + ew);
                float zebra = junction * (
                    step(0.83, cell.x) * step(0.25, frac(i.positionWS.z / 0.9))
                  + step(0.83, cell.y) * step(0.25, frac(i.positionWS.x / 0.9)));
                float marking = saturate(dashV + dashH + zebra * 0.85);
                half3 col = lerp(base.rgb * (0.92 + 0.14 * cell.x), lineColor.rgb, marking);

                Light l = GetMainLight();
                return half4(col * (0.38h + saturate(dot(normalize(i.normalWS), l.direction)) * l.color), 1.0h);
            }
            ENDHLSL
        }
        UsePass "Universal Render Pipeline/Lit/ShadowCaster"
    }
}
