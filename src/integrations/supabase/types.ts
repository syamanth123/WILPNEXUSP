export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      doubts: {
        Row: {
          category: string
          collaborative_answer_content: string | null
          collaborative_answer_updated_at: string | null
          collaborative_answer_updated_by: string | null
          created_at: string
          description: string
          id: string
          image_url: string | null
          is_anonymous: boolean | null
          response_count: number
          semester: string | null
          status: string
          student_avatar: string
          student_industry: string | null
          student_job_title: string | null
          student_name: string
          subject: string
          title: string
          topic: string
          updated_at: string
        }
        Insert: {
          category: string
          collaborative_answer_content?: string | null
          collaborative_answer_updated_at?: string | null
          collaborative_answer_updated_by?: string | null
          created_at?: string
          description: string
          id?: string
          image_url?: string | null
          is_anonymous?: boolean | null
          response_count?: number
          semester?: string | null
          status?: string
          student_avatar: string
          student_industry?: string | null
          student_job_title?: string | null
          student_name: string
          subject: string
          title: string
          topic: string
          updated_at?: string
        }
        Update: {
          category?: string
          collaborative_answer_content?: string | null
          collaborative_answer_updated_at?: string | null
          collaborative_answer_updated_by?: string | null
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          is_anonymous?: boolean | null
          response_count?: number
          semester?: string | null
          status?: string
          student_avatar?: string
          student_industry?: string | null
          student_job_title?: string | null
          student_name?: string
          subject?: string
          title?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      faculty_activities: {
        Row: {
          action_type: string
          created_at: string
          doubt_id: string | null
          doubt_title: string
          faculty_id: string
          id: string
        }
        Insert: {
          action_type: string
          created_at?: string
          doubt_id?: string | null
          doubt_title: string
          faculty_id: string
          id?: string
        }
        Update: {
          action_type?: string
          created_at?: string
          doubt_id?: string | null
          doubt_title?: string
          faculty_id?: string
          id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          related_doubt_id: string | null
          title: string
          type: string
          user_id: string
          user_role: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message: string
          related_doubt_id?: string | null
          title: string
          type: string
          user_id: string
          user_role: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          related_doubt_id?: string | null
          title?: string
          type?: string
          user_id?: string
          user_role?: string
        }
        Relationships: []
      }
      responses: {
        Row: {
          content: string
          created_at: string
          doubt_id: string
          helpful_count: number
          id: string
          is_faculty_verified: boolean | null
          is_helpful_clicked: boolean | null
          is_liked: boolean | null
          is_resolved: boolean | null
          likes: number
          responder_avatar: string
          responder_industry: string | null
          responder_job_title: string | null
          responder_name: string
          responder_type: string
        }
        Insert: {
          content: string
          created_at?: string
          doubt_id: string
          helpful_count?: number
          id?: string
          is_faculty_verified?: boolean | null
          is_helpful_clicked?: boolean | null
          is_liked?: boolean | null
          is_resolved?: boolean | null
          likes?: number
          responder_avatar: string
          responder_industry?: string | null
          responder_job_title?: string | null
          responder_name: string
          responder_type: string
        }
        Update: {
          content?: string
          created_at?: string
          doubt_id?: string
          helpful_count?: number
          id?: string
          is_faculty_verified?: boolean | null
          is_helpful_clicked?: boolean | null
          is_liked?: boolean | null
          is_resolved?: boolean | null
          likes?: number
          responder_avatar?: string
          responder_industry?: string | null
          responder_job_title?: string | null
          responder_name?: string
          responder_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "responses_doubt_id_fkey"
            columns: ["doubt_id"]
            isOneToOne: false
            referencedRelation: "doubts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
