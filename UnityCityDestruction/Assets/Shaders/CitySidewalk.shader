Shader "City/Sidewalk"
{
    Properties
    {
        _BaseColor ("Paving", Color) = (0.42,0.43,0.41,1)
        _JointColor ("Joints", Color) = (0.24,0.25,0.24,1)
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
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; };
            struct Varyings { float4 positionCS : SV_POSITION; float3 positionWS : TEXCOORD0; float3 normalWS : TEXCOORD1; };
            CBUFFER_START(UnityPerMaterial)
                float4 _BaseColor, _JointColor;
            CBUFFER_END
            Varyings vert(Attributes v)
            {
                Varyings o;
                VertexPositionInputs p = GetVertexPositionInputs(v.positionOS.xyz);
                o.positionCS = p.positionCS; o.positionWS = p.positionWS;
                o.normalWS = TransformObjectToWorldNormal(v.normalOS);
                return o;
            }
            half4 frag(Varyings i) : SV_Target
            {
                float2 g = frac(i.positionWS.xz / 1.6);
                float joint = step(0.94, max(g.x, g.y)) * 0.8;
                float grit = 0.92 + 0.08 * sin(i.positionWS.x * 7.3 + i.positionWS.z * 5.1);
                half3 col = lerp(_BaseColor.rgb * grit, _JointColor.rgb, joint);
                Light l = GetMainLight();
                return half4(col * (0.4h + saturate(dot(normalize(i.normalWS), l.direction)) * l.color), 1.0h);
            }
            ENDHLSL
        }
    }
}
