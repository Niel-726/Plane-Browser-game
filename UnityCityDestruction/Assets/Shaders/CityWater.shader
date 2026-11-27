Shader "City/Water"
{
    Properties
    {
        _DeepColor ("Deep", Color) = (0.06,0.22,0.34,1)
        _ShallowColor ("Shallow", Color) = (0.14,0.46,0.58,1)
        _FoamColor ("Foam", Color) = (0.85,0.93,0.95,1)
        _ShoreRadius ("Shore Radius", Float) = 384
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
            CBUFFER_START(UnityPerMaterial)
                float4 _DeepColor, _ShallowColor, _FoamColor;
                float _ShoreRadius;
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
                float r = length(i.positionWS.xz);
                float shore = saturate((r - _ShoreRadius + 30.0) / 60.0);
                float wave = sin(i.positionWS.x * 0.12 + _Time.y * 1.1)
                           * sin(i.positionWS.z * 0.09 - _Time.y * 0.8) * 0.5 + 0.5;
                float foam = smoothstep(0.82, 1.0, wave) * (1.0 - shore);
                half3 water = lerp(_ShallowColor.rgb, _DeepColor.rgb, shore);
                water += wave * 0.05;
                water = lerp(water, _FoamColor.rgb, foam * 0.75);
                Light l = GetMainLight();
                float spec = pow(saturate(dot(normalize(i.normalWS), l.direction)), 12.0);
                return half4(water + spec * 0.12h, 1.0h);
            }
            ENDHLSL
        }
    }
}
