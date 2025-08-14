# -*- coding: utf-8 -*-

from odoo import api, fields, models, _, tools
import logging
import datetime
from .config import EmailConfig
from ast import literal_eval
import re
from odoo.exceptions import AccessError
from odoo.exceptions import UserError

logging.basicConfig()

LEAVE_STATUS = [('Initiated', 'Initiated'), ('Submitted', 'Submitted'), ('Approved', 'Approved'), ('Rejected', 'Rejected')]
TYPE = [('Leave', 'Leave'), ('Work From Home', 'Work From Home')]


class leave_type(models.Model):
    _name = "leave.type"
    _description = "Employee Leave Type"
    _order = "name asc"
    _rec_name = "name"
    
    name = fields.Char('Leave Type', required=True)
    description = fields.Text("Leave Description")
    get_dates = fields.Boolean("Get Dates", default=False)
    active = fields.Boolean("Active", default=True)
    is_template = fields.Boolean("Use it as template", default=False)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        # ids=self.ids
        # cr=self.env.cr
        context = self.env.context
        result = super(leave_type, self).read(fields=fields, load=load)
        if 'params' in context and context['params'] and not self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            raise AccessError('You are not allowed to access this "Screen" \n Contact your administrator to request access if necessary. ')
        else:
            return result


class hr_employee_leave(models.Model):
    _name = "hr.employee.leave"
    _description = "Employee Leaves"
    _order = "create_date desc"
    
    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    from_date = fields.Date("From Date")
    to_date = fields.Date("To Date")
    comp_from_date = fields.Date("Comp Off From Date")
    comp_to_date = fields.Date("Comp Off To Date")
    is_from_date_partial_leave = fields.Boolean("Is From Date Partial Leave")
    is_to_date_partial_leave = fields.Boolean("Is To Date Partial Leave")
    leave_type_id = fields.Many2one("leave.type", "Leave Type", ondelete='restrict')
    leave_reason = fields.Text("Leave Reason")
    no_of_days = fields.Float("No. of Days")
    type = fields.Selection(TYPE, "Type", default="Leave", index=True)
    # employee_manager_id = fields.Many2one("employee.profile", "Employee's Manager", required = True, ondelete='cascade', index = True)
    status = fields.Selection(LEAVE_STATUS, "Status", default='Initiated', index=True)
    workflow_comments = fields.Char("Workflow Comments")
    submitted_datetime = fields.Datetime("Submitted Datetime")
    approved_datetime = fields.Datetime("Approved Datetime")
    approved_by = fields.Many2one("res.users", "Approved By")
    rejected_reason = fields.Text("Rejected Reason")

    fiscalyear_id = fields.Many2one("account.fiscalyear")
    fiscalperiod_id = fields.Many2one("account.period")

    @api.model
    def create(self, vals):
        cr = self._cr
        cr.execute("""SELECT CASE WHEN COUNT(id) > 0 THEN true else false END
            FROM hr_employee_leave hel
            WHERE employee_id = {2} 
            --AND '{0}' >= from_date AND '{0}' <= to_date 
            AND (from_date, to_date) OVERLAPS ('{0}'::DATE, '{1}'::DATE)
            AND status in ('Initiated', 'Submitted', 'Approved')""".format(vals['from_date'].strftime('%Y-%m-%d'), vals['to_date'].strftime('%Y-%m-%d'), int(vals['employee_id'])))
        is_leave_exists = cr.fetchone()
        if is_leave_exists and is_leave_exists[0]:
            raise UserError(_('Data already exists between dates {0} AND {1}'.format(vals['from_date'].strftime('%d/%m/%Y'), vals['to_date'].strftime('%d/%m/%Y'))))
        res = super(hr_employee_leave, self).create(vals)
        return res

    @api.model
    def get_dashboard_count(self):
        cr = self._cr
        cr.execute("""
            SELECT 
            COUNT(DISTINCT hel.id) FILTER(WHERE hel.status = 'Submitted') as submitted_count,
            COUNT(DISTINCT hel.id) FILTER(WHERE hel.status = 'Approved') as approved_count,
            COUNT(DISTINCT hel.id) FILTER(WHERE hel.status = 'Rejected') as rejected_count
            FROM hr_employee_leave hel
            LEFT JOIN employee_profile ep ON ep.id = hel.employee_id
            WHERE ep.company_id = {0}
        """.format(self.env.user.company_id.id))
        dashboardCountData = cr.dictfetchall()
        if dashboardCountData:
            dashboardCountData = dashboardCountData[0]
        return dashboardCountData
    
    @api.model
    def get_employee_leave_details(self, empid):
        """
        """
        cr = self._cr
        # uid=self.env.uid
        fields = ['employee_internal_id', 'employee_name', 'from_date', 'to_date', 'leave_type', 'no_of_days', 'leave_status']
        query = """
            SELECT ep.employee_internal_id, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) as employee_name,
            to_char(hel.from_date,'DD/MM/YYYY') from_date, to_char(hel.to_date,'DD/MM/YYYY') to_date, 
            lt.name leave_type, hel.no_of_days, hel.status as leave_status
            FROM employee_profile ep
            RIGHT JOIN hr_employee_leave hel ON ep.id = hel.employee_id
            RIGHT JOIN leave_type lt ON lt.id = hel.leave_type_id
            WHERE ep.id = {0}
        """.format(int(empid))
        cr.execute(query)
        employee_leave_obj = cr.dictfetchall()
        return {"data": employee_leave_obj, 'keys': fields}
    
    @api.model
    def get_employees_leaves_count_data(self):
        """
        """
        cr = self._cr
        # uid=self.env.uid
        query = """
            SELECT CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) as employee_name, 
            COUNT(DISTINCT hel.id) FILTER(WHERE hel.status = 'Approved') as leaves_taken,
            COUNT(DISTINCT hel.id) FILTER(WHERE hel.status = 'Rejected') as leaves_rejected,
            COUNT(DISTINCT hel.id) FILTER(WHERE hel.status = 'Submitted') as leaves_submitted,
            COUNT(DISTINCT hel.id) as leaves_total,
            ep.id emp_id
            FROM employee_profile ep
            LEFT JOIN hr_employee_leave hel ON ep.id = hel.employee_id
            WHERE ep.company_id = {0} AND hel.type = 'Leave'
            GROUP BY CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name), ep.id
        """.format(self.env.user.company_id.id)
        cr.execute(query)
        employee_leave_obj = cr.fetchall()
        return employee_leave_obj
    
    @api.model
    def get_leave_management_data(self, data):
        """
        """
        # cr = self._cr
        # uid=self.env.uid
        # global_search={}
        queryCondition = "" 
        # queryOrder = ""
        if not data:
            data = dict()
        query = """
            SELECT hel.id, ep.employee_internal_id, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) as employee_name,
            to_char(hel.from_date,'DD/MM/YYYY') from_date, to_char(hel.to_date,'DD/MM/YYYY') to_date,
            COALESCE(NULLIF(lt.name,''),'Work From Home'), hel.status, 
            CONCAT_WS(' ',epm.first_name, epm.middle_name, epm.last_name) as manager_name, hel.type, hel.no_of_days
            FROM hr_employee_leave hel
            LEFT JOIN employee_profile ep ON ep.id = hel.employee_id
            LEFT JOIN employee_profile epm ON epm.id = ep.manager_id
            LEFT JOIN leave_type lt ON lt.id = hel.leave_type_id
            WHERE 1=1  AND ep.company_id = {0}
        """.format(self.env.user.company_id.id)
        query += ' %(where)s'
        search_data = self.env['hr.employee.leave']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'hel')
            where_clause = "and "+where_clause if where_clause else where_clause
            if where_clause_params and where_clause_params[0] and not isinstance(where_clause_params[0], int):
                if isinstance(where_clause_params[0], int):
                    where_clause_params = where_clause_params[0]
                else:
                    where_clause_params = where_clause_params[0][0]
                where_clause = where_clause.replace('IN %s', '= %s')
                query = query % {'where': prefix_term('', where_clause)}
                query = query % where_clause_params
            else:
                query = query % {'where': prefix_term('', where_clause)}
                query = query % tuple(where_clause_params)
        if 'search' in data:
            search_dict = data['search']
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) >= 1:
                queryCondition = ''
                filter_dict = literal_eval(search_dict)
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    queryCondition += '''
                        AND(CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name)::text ilike '%s'
                            OR CONCAT_WS(' ', ep.first_name, ep.last_name)::text ilike '%s'
                            OR ep.employee_internal_id::text ilike '%s'
                            OR to_char(hel.from_date,'DD/MM/YYYY')::text ilike '%s'
                            OR to_char(hel.to_date,'DD/MM/YYYY')::text ilike '%s'
                            OR lt.name::text ilike '%s'
                        ) 
                    ''' % ('%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%', '%'+filter_dict['global_search_value']+'%')
                if 'type_filter' in filter_dict and filter_dict['type_filter']:
                    if 'Leave' in filter_dict['type_filter']:
                        queryCondition += ''' AND(hel.type = 'Leave')'''
                    if 'Work From Home' in filter_dict['type_filter']:
                        queryCondition += ''' AND(hel.type = 'Work From Home')'''
        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        data = self.execute_tree_view(query, queryCondition, queryOrder)
        form_action_id = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hr.xploria.employee.leave.form.view'), ('context', '=', '{}')])
        data['form_action_id'] = form_action_id.id if form_action_id else False
        return data
    
    @api.model
    def execute_tree_view(self, query, queryCondition, queryOrder):
        """
        """
        cr = self.env.cr
        # result = {}
        cr.execute('''select count(*) from ('''+query+queryCondition+''')main''')
        count = cr.fetchone()
        cr.execute(query+queryCondition+queryOrder) 
        data = cr.fetchall()
        result = {'count': count and count[0],
                  'data': data}
        return result
    
    @api.model
    def delete_employee_leave_data(self, data):
        # cr = self._cr
        record_id = int(data['record_id'])
        leaveObj = self.env['hr.employee.leave'].browse(record_id)
        if leaveObj.status not in ('Initiated', 'Submitted'):
            return False
        leaveObj.unlink()
        return True
    
    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        # ids=self.ids
        # cr=self.env.cr
        # context = self.env.context
        result = super(hr_employee_leave, self).read(fields=fields, load=load)
        for employee_leave_obj in result:
            if 'from_date' in employee_leave_obj and employee_leave_obj['from_date']:
                employee_leave_obj['from_date'] = employee_leave_obj['from_date'].strftime('%d/%m/%Y')
            if 'to_date' in employee_leave_obj and employee_leave_obj['to_date']:
                employee_leave_obj['to_date'] = employee_leave_obj['to_date'].strftime('%d/%m/%Y')
        return result
    
    @api.model
    def save_employee_leave_data(self, data):
        # cr = self._cr
        if 'from_date' in data and data['from_date']:
            data['from_date'] = datetime.datetime.strptime(data['from_date'], "%d/%m/%Y")
        if 'to_date' in data and data['to_date']:
            data['to_date'] = datetime.datetime.strptime(data['to_date'], "%d/%m/%Y")
        if 'comp_from_date' in data and data['comp_from_date']:
            data['comp_from_date'] = datetime.datetime.strptime(data['comp_from_date'], "%d/%m/%Y")
        else:
            data['comp_from_date'] = None
        if 'comp_to_date' in data and data['comp_to_date']:
            data['comp_to_date'] = datetime.datetime.strptime(data['comp_to_date'], "%d/%m/%Y")
        else:
            data['comp_to_date'] = None
        if 'id' in data and data['id']:
            self.env['hr.employee.leave'].browse(data['id']).write(data)
            record_id = data['id']
        else:
            data['employee_id'] = self.env['employee.profile'].search([('user_id', '=', self.env.user.id)]).id
            # data['employee_manager_id'] = self.env['employee.profile'].search([('user_id','=',self.env.user.id)]).manager_id.id
            # logging.info(data)
            leaveObj = self.env['hr.employee.leave'].create(data)
            record_id = leaveObj.id
        return record_id
    
    @api.model
    def submit_employee_leave_data(self, data):
        # logging.info("Inside Submit Leave Start = ",datetime.datetime.now())
        # cr = self._cr
        data['status'] = 'Submitted'
        data['submitted_datetime'] = datetime.datetime.utcnow()
        if 'from_date' in data and data['from_date']:
            data['from_date'] = datetime.datetime.strptime(data['from_date'], "%d/%m/%Y")
        else:
            data['from_date'] = None
        if 'to_date' in data and data['to_date']:
            data['to_date'] = datetime.datetime.strptime(data['to_date'], "%d/%m/%Y")
        else:
            data['to_date'] = None
        if 'comp_from_date' in data and data['comp_from_date']:
            data['comp_from_date'] = datetime.datetime.strptime(data['comp_from_date'], "%d/%m/%Y")
        else:
            data['comp_from_date'] = None
        if 'comp_to_date' in data and data['comp_to_date']:
            data['comp_to_date'] = datetime.datetime.strptime(data['comp_to_date'], "%d/%m/%Y")
        else:
            data['comp_to_date'] = None
        if 'id' in data and data['id']:
            self.env['hr.employee.leave'].browse(data['id']).write(data)
            record_id = data['id']
        else:
            data['employee_id'] = self.env['employee.profile'].search([('user_id', '=', self.env.user.id)]).id
            # data['employee_manager_id'] = self.env['employee.profile'].search([('user_id','=',self.env.user.id)]).manager_id.id
            # logging.info(data)
            leaveObj = self.env['hr.employee.leave'].create(data)
            record_id = leaveObj.id
            self.send_leave_submission_email(int(record_id))
        # logging.info("Inside Submit Leave End = ",datetime.datetime.now())
        return record_id
    
    @api.model
    def send_leave_submission_email(self, leaveId):
        # logging.info('Inside Send Leave Mail Start = ', datetime.datetime.now())
        cr = self.env.cr
        # context = dict(self.env.context)
        dataObj = {}
        # adminEmailObj = False
        admin_email_list = EmailConfig.getAdminEmail(self, cr)
        leaveObj = self.env['hr.employee.leave'].browse(leaveId)
        mail_corres_obj = self.env['employee.mail.correspondence']
        # mail_server_result = EmailConfig.get_server_config(self, cr)
        if leaveObj.type == "Leave":
            dataObj.update({'empObj': leaveObj.employee_id, 'leaveObj': leaveObj})
        elif leaveObj.type == "Work From Home":
            dataObj.update({'empObj': leaveObj.employee_id, 'wfhObj': leaveObj})
        # Email To Admins
        employee_initiation_template = self.env['email.template'].search_read([('name', '=', 'Leave Submission')], ['email_subject', 'email_body'])
        if employee_initiation_template and employee_initiation_template[0]:
            email_body = employee_initiation_template[0]['email_body']
            email_subject = employee_initiation_template[0]['email_subject']
        else:
            # logging.error('Configure Email Template name as - "Leave Submission"')
            email_body = ''
            email_subject = ''
        if email_body:
            # logging.info('Inside Send Leave Mail Parse Body and Subject = ',datetime.datetime.now())
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Leave Submission')
            email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Leave Submission')
            mail_corres_obj.send_automated_email(email_subject, email_body, admin_email_list, '', leaveObj.employee_id)
        # if adminEmailObj:
        #     adminEmailObj.send()
        # logging.info('Inside Send Leave Mail End = ',datetime.datetime.now())
        return True
    
    @api.model
    def approve_employee_leave(self, leave_id):
        # cr = self._cr
        self.env['hr.employee.leave'].browse(int(leave_id)).write({'status': 'Approved', 'approved_datetime': datetime.datetime.utcnow(), 'approved_by': self.env.user.id})
        self.send_leave_approval_mail(int(leave_id))
        return True

    @api.model
    def send_leave_approval_mail(self, leave_id):
        # cr = self.env.cr
        dataObj = {}
        leaveObj = self.env['hr.employee.leave'].browse(leave_id)
        employee_mail = leaveObj.employee_id.email
        receiver_name = leaveObj.employee_id.name
        receiver_mail = tools.formataddr((receiver_name, employee_mail or u"False"))
        if employee_mail:
            mail_corres_obj = self.env['employee.mail.correspondence']
            if leaveObj.type == "Leave":
                dataObj.update({'empObj': leaveObj.employee_id, 'leaveObj': leaveObj})
            elif leaveObj.type == "Work From Home":
                dataObj.update({'empObj': leaveObj.employee_id, 'wfhObj': leaveObj})

            leave_approval_template = self.env['email.template'].search_read([('name', '=', 'Leave Approval')], ['email_subject', 'email_body'])
            if leave_approval_template and leave_approval_template[0]:
                email_body = leave_approval_template[0]['email_body']
                email_subject = leave_approval_template[0]['email_subject']
            else:
                email_body = ''
                email_subject = ''
            if email_body:
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Leave Approval')
                email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Leave Approval')
                mail_corres_obj.send_automated_email(email_subject, email_body, receiver_mail, '', leaveObj.employee_id)
        return True

    @api.model
    def reject_employee_leave(self, leave_id, rejected_reason):
        # cr = self._cr
        self.env['hr.employee.leave'].browse(int(leave_id)).write({'status': 'Rejected', 'approved_by': self.env.user.id, 'rejected_reason': rejected_reason})
        self.send_leave_rejection_mail(int(leave_id))
        return True

    @api.model
    def send_leave_rejection_mail(self, leave_id):
        # cr=self.env.cr
        dataObj = {}
        leaveObj = self.env['hr.employee.leave'].browse(leave_id)
        employee_mail = leaveObj.employee_id.email
        receiver_name = leaveObj.employee_id.name
        receiver_mail = tools.formataddr((receiver_name, employee_mail or u"False"))
        if employee_mail:
            mail_corres_obj = self.env['employee.mail.correspondence']
            if leaveObj.type == "Leave":
                dataObj.update({'empObj': leaveObj.employee_id, 'leaveObj': leaveObj})
            elif leaveObj.type == "Work From Home":
                dataObj.update({'empObj': leaveObj.employee_id, 'wfhObj': leaveObj})

            leave_rejection_template = self.env['email.template'].search_read([('name', '=', 'Leave Rejection')], ['email_subject', 'email_body'])
            if leave_rejection_template and leave_rejection_template[0]:
                email_body = leave_rejection_template[0]['email_body']
                email_subject = leave_rejection_template[0]['email_subject']
            else:
                email_body = ''
                email_subject = ''
            if email_body:
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Leave Rejection')
                email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Leave Rejection')
                mail_corres_obj.send_automated_email(email_subject, email_body, receiver_mail, '', leaveObj.employee_id)
        return True
    
    @api.model
    def get_approved_leave_data(self):
        cr = self._cr
        # employee_leave_obj = self.env['hr.employee.leave'].search_read([('status','=','Submitted')])
        fields = ['id', 'employee_internal_id', 'type', 'employee_name', 'from_date', 'to_date', 'leave_type', 'no_of_days', 'approved_by']
        cr.execute("""
            SELECT hel.id as id, ep.employee_internal_id, hel.type as type, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) employee_name, 
            to_char(hel.from_date,'DD/MM/YYYY') from_date, to_char(hel.to_date,'DD/MM/YYYY') to_date, COALESCE(NULLIF(lt.name,''), 'Work From Home') leave_type, hel.no_of_days, rp.name approved_by
            FROM hr_employee_leave hel
            LEFT JOIN employee_profile ep ON ep.id = hel.employee_id
            LEFT JOIN employee_profile epm ON epm.id = ep.manager_id
            LEFT JOIN leave_type lt ON lt.id = hel.leave_type_id
            LEFT JOIN res_users ru ON ru.id = hel.approved_by
            LEFT JOIN res_partner rp ON rp.id = ru.partner_id
            WHERE hel.status = 'Approved' AND ep.company_id = {0}
        """.format(self.env.user.company_id.id))
        employee_leave_obj = cr.dictfetchall()
        return {"data": employee_leave_obj, 'keys': fields}
    
    @api.model
    def get_rejected_leave_data(self):
        cr = self._cr
        # employee_leave_obj = self.env['hr.employee.leave'].search_read([('status','=','Submitted')])
        fields = ['id', 'employee_internal_id', 'type', 'employee_name', 'from_date', 'to_date', 'leave_type', 'no_of_days', 'approved_by']
        cr.execute("""
            SELECT hel.id as id, ep.employee_internal_id, hel.type as type, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) employee_name, 
            to_char(hel.from_date,'DD/MM/YYYY') from_date, to_char(hel.to_date,'DD/MM/YYYY') to_date, COALESCE(NULLIF(lt.name,''),'Work From Home') leave_type, hel.no_of_days, rp.name approved_by
            FROM hr_employee_leave hel
            LEFT JOIN employee_profile ep ON ep.id = hel.employee_id
            LEFT JOIN employee_profile epm ON epm.id = ep.manager_id
            LEFT JOIN leave_type lt ON lt.id = hel.leave_type_id
            LEFT JOIN res_users ru ON ru.id = hel.approved_by
            LEFT JOIN res_partner rp ON rp.id = ru.partner_id
            WHERE hel.status = 'Rejected' AND ep.company_id = {0}
        """.format(self.env.user.company_id.id))
        employee_leave_obj = cr.dictfetchall()
        return {"data": employee_leave_obj, 'keys': fields}
    
    @api.model
    def get_approval_pending_leave_data(self):
        cr = self._cr
        # employee_leave_obj = self.env['hr.employee.leave'].search_read([('status','=','Submitted')])
        fields = ['id', 'employee_internal_id', 'type', 'employee_name', 'from_date', 'to_date', 'leave_type', 'no_of_days', 'status']
        cr.execute("""
            SELECT hel.id as id, ep.employee_internal_id, hel.type as type, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) employee_name, 
            to_char(hel.from_date,'DD/MM/YYYY') from_date, to_char(hel.to_date,'DD/MM/YYYY') to_date, 
            COALESCE(NULLIF(CASE WHEN hel.comp_from_date IS NOT NULL THEN
            CONCAT(lt.name, ' (', to_char(hel.comp_from_date,'DD/MM/YYYY'), ' - ', to_char(hel.comp_from_date,'DD/MM/YYYY'), ')')
            ELSE lt.name END,'') ,'Work From Home')leave_type, 
            hel.no_of_days, hel.status
            FROM hr_employee_leave hel
            LEFT JOIN employee_profile ep ON ep.id = hel.employee_id
            LEFT JOIN employee_profile epm ON epm.id = ep.manager_id
            LEFT JOIN leave_type lt ON lt.id = hel.leave_type_id
            --LEFT JOIN res_users ru ON ru.id = hel.approved_by
            WHERE hel.status = 'Submitted' AND ep.company_id = {0}
        """.format(self.env.user.company_id.id))
        employee_leave_obj = cr.dictfetchall()
        return {"data": employee_leave_obj, 'keys': fields}
    
    @api.model
    def get_leave_management_details(self, ip_data=None):
        cr = self._cr
        data = dict()
        data['employee_leave_obj'] = []
        # user_company_id = self.env.user.company_id.id
        employee_leave_id = ip_data.get('employee_leave_id', False)
        if employee_leave_id:
            if self.check_employee_record_access(employee_leave_id):
                cr.execute("""
                    SELECT ep.employee_internal_id, CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name) as employee_name,
                        to_char(hel.from_date,'DD/MM/YYYY'), to_char(hel.to_date,'DD/MM/YYYY'), lt.name, hel.status, CONCAT_WS(' ',epm.first_name, epm.middle_name, epm.last_name) as manager_name,
                        lt.id as leave_type_id,
                        hel.is_from_date_partial_leave, hel.is_to_date_partial_leave, hel.leave_reason, hel.no_of_days,
                        to_char(hel.comp_from_date,'DD/MM/YYYY'), to_char(hel.comp_to_date,'DD/MM/YYYY'), lt.get_dates,
                        hel.rejected_reason
                        FROM hr_employee_leave hel
                        LEFT JOIN employee_profile ep ON ep.id = hel.employee_id
                        LEFT JOIN employee_profile epm ON epm.id = ep.manager_id
                        LEFT JOIN leave_type lt ON lt.id = hel.leave_type_id
                        WHERE hel.id = {0}
                """.format(employee_leave_id))
                employee_leave_obj = cr.fetchone()
                # employee_leave_obj = self.env['hr.employee.leave'].search_read([('id','=',employee_leave_id)])
                # logging.info(employee_leave_obj)
                # employee_leave_obj = employee_leave_obj[0]
                data['employee_leave_obj'] = employee_leave_obj
                return data 
            else:
                data['has_access'] = False
                return data 
        return data
    
    @api.model
    def check_employee_record_access(self, empLeaveId):
        try:
            self.env['hr.employee.leave'].browse(empLeaveId).check_access_rule('read')
            return True
        except Exception:
            logging.error('Failed.', exc_info=True)
            return False
    