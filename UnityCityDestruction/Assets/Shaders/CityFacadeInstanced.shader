Shader "City/FacadeInstanced"
{
    Properties
    {
        _BaseMap ("Facade Atlas", 2D) = "white" {}
        _Tint ("Tint", Color) = (1,1,1,1)
        _Floors ("Storeys", Float) = 8
        _DamageAmount ("Damage", Range(0,1)) = 0
        _FacadeIndex ("Facade Style", Range(0,3)) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }

        // Without a ShadowCaster pass the facade shader casts no shadows.
        UsePass "Universal Render Pipeline/Lit/ShadowCaster"

        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode"="UniversalForward" }
            ZWrite On
            Cull Back

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float3 positionWS : TEXCOORD0;
                float3 normalWS   : TEXCOORD1;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _Tint;
                float  _Floors;
                float  _DamageAmount;
                float  _FacadeIndex;
                float4 _BaseMap_ST;
            CBUFFER_END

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

            half4 frag(Varyings i) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                float3 n = normalize(i.normalWS);

                // World-space facade projection: one 7.2m bay / 3.6m storey.
                float2 w = abs(n.x) > abs(n.z)
                    ? float2(i.positionWS.z, i.positionWS.y)
                    : float2(i.positionWS.x, i.positionWS.y);
                float2 cell = float2(w.x / 7.2, w.y / 3.6);
                // Four atlas styles (2x2 quadrants), selected per instance.
                float2 quadrant = float2(fmod(_FacadeIndex, 2.0), floor(_FacadeIndex / 2.0)) * 0.5;
                float2 atlasUV = quadrant + frac(cell) * 0.5;
                half4 tex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, atlasUV);

                half3 base = tex.rgb * _Tint.rgb;
                float2 hashCell = floor(cell) + float2(0.0, _Floors);
                float lit = step(0.55, frac(sin(dot(hashCell, float2(12.9898, 78.233))) * 43758.5453));
                half3 scorch = lerp(base, half3(0.12, 0.09, 0.08), saturate(_DamageAmount * 0.78h));
                half3 ember = half3(1.0h, 0.28h, 0.06h) * saturate((_DamageAmount - 0.35h) * 1.4h) * lit;

                Light l = GetMainLight();
                half ndl = saturate(dot(n, l.direction));
                // Lit windows are emissive: they must read at night/in shadow
                // instead of being multiplied away by the main light term.
                half3 windows = half3(1.25h, 0.9h, 0.5h) * lit
                    * (1.0h - saturate(_DamageAmount) * 0.6h) * 0.38h;
                half3 shaded = scorch * (0.32h + ndl * l.color);
                return half4(shaded + ember + windows, 1.0h);
            }
            ENDHLSL
        }
    }
}
