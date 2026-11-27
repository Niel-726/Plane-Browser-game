Shader "City/Foliage"
{
    Properties
    {
        _BaseColor ("Leaf Colour", Color) = (0.22,0.5,0.26,1)
        _WindStrength ("Wind", Range(0,1)) = 0.18
        _WindSpeed ("Wind Speed", Range(0,4)) = 1.2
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
            struct Varyings { float4 positionCS : SV_POSITION; float3 normalWS : TEXCOORD0; float3 colorHint : TEXCOORD1; UNITY_VERTEX_INPUT_INSTANCE_ID };

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseColor;
                float _WindStrength;
                float _WindSpeed;
            CBUFFER_END

            Varyings vert(Attributes v)
            {
                Varyings o;
                UNITY_SETUP_INSTANCE_ID(v);
                UNITY_TRANSFER_INSTANCE_ID(v, o);
                float3 p = v.positionOS.xyz;
                float sway = sin(_Time.y * _WindSpeed + p.x * 0.7 + p.z * 0.5)
                           * _WindStrength * saturate(p.y + 0.5);
                p.x += sway;
                p.z += sway * 0.45;
                VertexPositionInputs pos = GetVertexPositionInputs(p);
                o.positionCS = pos.positionCS;
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                o.colorHint = p;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                float3 n = normalize(i.normalWS);
                Light l = GetMainLight();
                float shade = saturate(dot(n, l.direction));
                float variation = 0.86 + 0.14 * sin(i.colorHint.x * 3.1 + i.colorHint.z * 2.3);
                return half4(_BaseColor.rgb * variation * (0.42h + shade * l.color), 1.0h);
            }
            ENDHLSL
        }
        UsePass "Universal Render Pipeline/Lit/ShadowCaster"
    }
}
