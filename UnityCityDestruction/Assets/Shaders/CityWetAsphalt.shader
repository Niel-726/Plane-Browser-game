Shader "City/WetAsphalt"
{
    Properties
    {
        _BaseMap ("Asphalt Atlas", 2D) = "white" {}
        _BaseColor ("Base Colour", Color) = (0.22,0.24,0.26,1)
        _SmoothnessDry ("Dry Smoothness", Range(0,1)) = 0.18
        _SmoothnessWet ("Wet Smoothness", Range(0,1)) = 0.82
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
            #pragma target 3.0
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; float2 uv : TEXCOORD0; };
            struct Varyings { float4 positionCS : SV_POSITION; float3 positionWS : TEXCOORD0; float3 normalWS : TEXCOORD1; float2 uv : TEXCOORD2; };

            TEXTURE2D(_BaseMap); SAMPLER(sampler_BaseMap);
            CBUFFER_START(UnityPerMaterial)
                float4 _BaseColor;
                float _SmoothnessDry;
                float _SmoothnessWet;
                float4 _BaseMap_ST;
            CBUFFER_END

            Varyings vert(Attributes v)
            {
                Varyings o;
                VertexPositionInputs p = GetVertexPositionInputs(v.positionOS.xyz);
                o.positionCS = p.positionCS;
                o.positionWS = p.positionWS;
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                o.uv = TRANSFORM_TEX(v.uv, _BaseMap);
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                float3 n = normalize(i.normalWS);
                half3 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.uv).rgb * _BaseColor.rgb;

                // Cheap puddle noise from world position (no extra texture).
                float noise = sin(i.positionWS.x * 0.21 + sin(i.positionWS.z * 0.13)) * 0.5 + 0.5;
                float wet = smoothstep(0.55, 0.85, noise);
                float smoothness = lerp(_SmoothnessDry, _SmoothnessWet, wet);

                Light l = GetMainLight();
                half ndl = saturate(dot(n, l.direction));
                half3 viewDir = normalize(_WorldSpaceCameraPos.xyz - i.positionWS);
                half3 refl = reflect(-viewDir, n);
                // Probe/light-probe ambient stands in for URP's absent SSR.
                half3 ambient = SampleSH(refl) * smoothness * wet * 0.35;
                return half4(albedo * (0.3h + ndl * l.color) + ambient, 1.0h);
            }
            ENDHLSL
        }
    }
}
